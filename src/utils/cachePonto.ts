// src/utils/cachePonto.ts
import { collection, getDocs, doc, setDoc, serverTimestamp } from 'firebase/firestore';
import { db } from '../services/firebase';
import { dbFolha } from '../services/firebaseFolha';

// Chaves padronizadas para o localStorage
const CHAVE_FUNCIONARIOS = 'cache_ponto_funcionarios_v1';
const CHAVE_FILA_OFFLINE = 'cache_ponto_fila_sincronizacao_v1';

export interface FuncionarioCache {
  id: string;
  nome: string;
  matricula: string;
  status?: string;
}

/**
 * 1. GESTÃO DE COLABORADORES (MATRÍCULAS)
 * Mantém uma lista leve (apenas ID, Nome, Matrícula e Status) em cache local
 * para que a busca por matrícula seja instantânea (0ms).
 */
export const obterFuncionariosEmCache = (): FuncionarioCache[] => {
  try {
    const bruto = localStorage.getItem(CHAVE_FUNCIONARIOS);
    if (!bruto) return [];
    const parsed = JSON.parse(bruto);
    return Array.isArray(parsed.dados) ? parsed.dados : [];
  } catch {
    return [];
  }
};

export const atualizarCacheFuncionarios = async (): Promise<FuncionarioCache[]> => {
  try {
    const snap = await getDocs(collection(db, 'funcionarios'));
    const listaLimpa: FuncionarioCache[] = snap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        nome: data.nome || '',
        matricula: String(data.matricula || '').trim(),
        status: data.status || 'ativo',
      };
    });

    localStorage.setItem(
      CHAVE_FUNCIONARIOS,
      JSON.stringify({
        atualizadoEm: Date.now(),
        dados: listaLimpa,
      })
    );
    return listaLimpa;
  } catch (e) {
    // Se estiver sem internet, devolve o que já está guardado
    return obterFuncionariosEmCache();
  }
};

/**
 * 2. CACHE DO REGISTRO DE PONTO DO DIA
 * Chave vinculada ao ID do funcionário e à data exata (YYYY-MM-DD).
 * Na virada do dia, uma nova chave é usada automaticamente e as antigas são limpas.
 */
export const obterPontoHojeCache = (funcionarioId: string, dataHojeStr: string) => {
  try {
    const chave = `cache_ponto_dia_${funcionarioId}_${dataHojeStr}`;
    const bruto = localStorage.getItem(chave);
    return bruto ? JSON.parse(bruto) : null;
  } catch {
    return null;
  }
};

export const salvarPontoHojeCache = (funcionarioId: string, dataHojeStr: string, dadosPonto: any) => {
  try {
    const chave = `cache_ponto_dia_${funcionarioId}_${dataHojeStr}`;
    localStorage.setItem(chave, JSON.stringify(dadosPonto));
    limparCachesAntigos(dataHojeStr);
  } catch {
    /* Ignora se o armazenamento estiver cheio */
  }
};

/**
 * Remove automaticamente caches de dias anteriores para manter a memória leve e segura.
 */
const limparCachesAntigos = (dataHojeStr: string) => {
  try {
    Object.keys(localStorage).forEach((key) => {
      if (key.startsWith('cache_ponto_dia_') && !key.endsWith(dataHojeStr)) {
        localStorage.removeItem(key);
      }
    });
  } catch {
    /* Ignora erros de leitura */
  }
};

/**
 * 3. CACHE DE PENDÊNCIAS DE ASSINATURA (Evita ler todo o histórico a cada batida)
 * Guarda o resultado por 6 horas ou até o funcionário regularizar.
 */
export const obterPendenciasCache = (funcionarioId: string, dataHojeStr: string): any[] | null => {
  try {
    const chave = `cache_pendencias_${funcionarioId}_${dataHojeStr}`;
    const bruto = localStorage.getItem(chave);
    if (!bruto) return null;

    const { expiraEm, lista } = JSON.parse(bruto);
    if (Date.now() > expiraEm) {
      localStorage.removeItem(chave);
      return null;
    }
    return lista;
  } catch {
    return null;
  }
};

export const salvarPendenciasCache = (funcionarioId: string, dataHojeStr: string, lista: any[]) => {
  try {
    const chave = `cache_pendencias_${funcionarioId}_${dataHojeStr}`;
    // Validade de 6 horas (em milissegundos)
    const expiraEm = Date.now() + 6 * 60 * 60 * 1000;
    localStorage.setItem(chave, JSON.stringify({ expiraEm, lista }));
  } catch {
    /* Ignora */
  }
};

export const limparPendenciasCache = (funcionarioId: string, dataHojeStr: string) => {
  localStorage.removeItem(`cache_pendencias_${funcionarioId}_${dataHojeStr}`);
};

/**
 * 4. FILA DE SINCRONIZAÇÃO OFFLINE (SEGURANÇA CONTRA QUEDA DE INTERNET)
 * Se o envio imediato falhar por falta de rede, guarda o pacote localmente
 * e reenvia automaticamente assim que a conexão voltar.
 */
export interface ItemFilaPonto {
  idDocumento: string;
  dados: any;
  criadoEm: number;
}

export const enfileirarBatidaOffline = (idDocumento: string, dados: any) => {
  try {
    const filaAtual: ItemFilaPonto[] = JSON.parse(localStorage.getItem(CHAVE_FILA_OFFLINE) || '[]');
    // Remove serverTimestamp() pois não é serializável em JSON
    const dadosSerializaveis = { ...dados };
    delete dadosSerializaveis.ultimaAtualizacao;

    filaAtual.push({
      idDocumento,
      dados: dadosSerializaveis,
      criadoEm: Date.now(),
    });
    localStorage.setItem(CHAVE_FILA_OFFLINE, JSON.stringify(filaAtual));
  } catch (e) {
    console.error('Erro ao enfileirar batida offline:', e);
  }
};

export const processarFilaOffline = async (): Promise<number> => {
  try {
    const bruto = localStorage.getItem(CHAVE_FILA_OFFLINE);
    if (!bruto) return 0;

    const fila: ItemFilaPonto[] = JSON.parse(bruto);
    if (fila.length === 0) return 0;

    const restantes: ItemFilaPonto[] = [];
    let sincronizados = 0;

    for (const item of fila) {
      try {
        const docRef = doc(dbFolha, 'registros_ponto', item.idDocumento);
        await setDoc(
          docRef,
          {
            ...item.dados,
            ultimaAtualizacao: serverTimestamp(),
            sincronizadoViaCache: true,
          },
          { merge: true }
        );
        sincronizados++;
      } catch {
        // Mantém na fila se ainda estiver sem internet
        restantes.push(item);
      }
    }

    localStorage.setItem(CHAVE_FILA_OFFLINE, JSON.stringify(restantes));
    return sincronizados;
  } catch {
    return 0;
  }
};