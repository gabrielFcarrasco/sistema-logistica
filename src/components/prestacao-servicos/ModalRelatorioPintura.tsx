// src/components/prestacao-servicos/ModalRelatorioPintura.tsx
import { useState, useEffect } from 'react';
import { doc, updateDoc, serverTimestamp, addDoc, collection } from 'firebase/firestore';
import { db } from '../../services/firebase';
import { gerarPdfRelatorioPintura } from '../../utils/pdfPintura';

import { X, ClipboardCheck, PaintBucket, CheckCircle, Thermometer, Info, Layers, HelpCircle } from 'lucide-react';
import Button from '../ui/Button';
import Input from '../ui/Input';

interface Props {
  aberto: boolean;
  onClose: () => void;
  truque: any;
  avisar: (msg: string, tipo?: 'sucesso' | 'erro') => void;
}

export default function ModalRelatorioPintura({ aberto, onClose, truque, avisar }: Props) {
  // ==========================================
  // 1. ESTADOS DO FORMULÁRIO (DADOS TÉCNICOS)
  // ==========================================
  const [loteA, setLoteA] = useState('');
  const [loteB, setLoteB] = useState('');
  const [diluicao, setDiluicao] = useState('5%');
  const [substrato, setSubstrato] = useState('Aço Carbono');
  const [preparacao, setPreparacao] = useState('Jateamento Abrasivo Sa 2½');
  const [formaAplicacao, setFormaAplicacao] = useState('Pistola de caneco');
  const [horaInicio, setHoraInicio] = useState('');
  const [horaFim, setHoraFim] = useState('');

  // Condições Climáticas
  const [ura, setUra] = useState('');
  const [ta, setTa] = useState('');
  const [ts, setTs] = useState('');
  const [td, setTd] = useState('');
  const [diferencaTsTd, setDiferencaTsTd] = useState('');
  
  // Medições de Espessura e Perfil
  const [rugosidade, setRugosidade] = useState('');
  const [epu1, setEpu1] = useState('');
  const [epu2, setEpu2] = useState('');
  const [eps, setEps] = useState('');
  const [observacoes, setObservacoes] = useState('');

  // ==========================================
  // 2. FUNÇÕES AUXILIARES E CÁLCULOS
  // ==========================================

  /**
   * Permite digitar livremente números, pontos, vírgulas e sinal negativo
   * sem bloquear o teclado numérico no telemóvel ou computador.
   */
  const limparNumeroDecimal = (valor: string) => {
    return valor.replace(/[^0-9.,-]/g, '');
  };

  /**
   * Calcula automaticamente a diferença entre a Temperatura do Substrato (Ts)
   * e a Temperatura do Ponto de Orvalho (Td).
   */
  useEffect(() => {
    const valorTs = parseFloat(ts.replace(',', '.'));
    const valorTd = parseFloat(td.replace(',', '.'));

    if (!isNaN(valorTs) && !isNaN(valorTd)) {
      setDiferencaTsTd((valorTs - valorTd).toFixed(1));
    } else {
      setDiferencaTsTd('');
    }
  }, [ts, td]);

  /**
   * Limpa o formulário sempre que o modal abre para uma nova peça.
   */
  useEffect(() => {
    if (aberto) {
      setLoteA(''); setLoteB(''); setUra(''); setTa(''); setTs(''); setTd('');
      setRugosidade(''); setEpu1(''); setEpu2(''); setEps(''); setObservacoes('');
      setHoraInicio(''); setHoraFim('');
    }
  }, [aberto, truque]);

  /**
   * Valida os campos obrigatórios, guarda os dados no Firebase,
   * move o truque para a coluna do Galpão e descarrega o PDF na hora.
   */
  const salvarEAvancar = async () => {
    if (!epu1 || !eps) {
      return avisar("Preencha pelo menos as medições de EPU 1 e EPS Final.", "erro");
    }

    const dadosRelatorio = {
      truqueId: truque.id,
      identificacao: truque.identificacao,
      produto: { loteA, loteB, diluicao },
      processo: { substrato, preparacao, formaAplicacao, horaInicio, horaFim },
      clima: { ura, ta, ts, td, diferencaTsTd },
      medicoes: { rugosidade, epu1, epu2, eps },
      observacoes,
      dataPreenchimentoTexto: new Date().toLocaleDateString('pt-BR')
    };

    try {
      // 1. Guarda no histórico geral de relatórios
      await addDoc(collection(db, 'relatorios_pintura'), {
        ...dadosRelatorio,
        dataRelatorio: serverTimestamp()
      });

      // 2. Guarda uma cópia vinculada diretamente ao truque e move para o Galpão
      await updateDoc(doc(db, 'truques_producao', truque.id), { 
        status: 'pintado', 
        dataPintura: serverTimestamp(),
        possuiRelatorioPintura: true,
        relatorioPintura: dadosRelatorio
      });

      // 3. Gera e descarrega o PDF automaticamente
      gerarPdfRelatorioPintura(truque, dadosRelatorio);

      avisar("Relatório salvo e PDF gerado com sucesso!");
      onClose();
    } catch (e) {
      avisar("Erro ao salvar o relatório.", "erro");
    }
  };

  if (!aberto || !truque) return null;

  const diffNumerica = parseFloat(diferencaTsTd);
  const alertaOrvalho = !isNaN(diffNumerica) && diffNumerica < 3;

  // ==========================================
  // 3. INTERFACE VISUAL (MODAL + LEGENDAS)
  // ==========================================
  return (
    <div style={{ position: 'fixed', inset: 0, backgroundColor: 'rgba(15, 23, 42, 0.75)', zIndex: 9999, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '15px', backdropFilter: 'blur(4px)' }}>
      <div style={{ backgroundColor: 'white', width: '100%', maxWidth: '850px', maxHeight: '92vh', overflowY: 'auto', borderRadius: '16px', padding: '24px', boxShadow: '0 25px 50px -12px rgba(0,0,0,0.4)' }}>
        
        {/* CABEÇALHO */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '1px solid #e2e8f0', paddingBottom: '15px', marginBottom: '15px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <div style={{ backgroundColor: '#eff6ff', padding: '8px', borderRadius: '10px' }}>
              <ClipboardCheck color="#3b82f6" size={24} />
            </div>
            <div>
              <h2 style={{ margin: 0, fontSize: '18px', color: '#0f172a', fontWeight: '800' }}>Relatório de Pintura: {truque.identificacao}</h2>
              <span style={{ fontSize: '12px', color: '#64748b' }}>Ficha Técnica de Inspeção e Controle de Qualidade</span>
            </div>
          </div>
          <button onClick={onClose} style={{ background: '#f1f5f9', border: 'none', cursor: 'pointer', padding: '8px', borderRadius: '50%' }}><X size={20} color="#475569" /></button>
        </div>

        {/* GUIA RÁPIDO */}
        <div style={{ backgroundColor: '#fffbeb', border: '1px solid #fde68a', borderRadius: '10px', padding: '10px 14px', marginBottom: '18px', display: 'flex', alignItems: 'center', gap: '10px', fontSize: '12px', color: '#92400e' }}>
          <HelpCircle size={18} color="#d97706" style={{ flexShrink: 0 }} />
          <span>
            <strong>Guia Rápido:</strong> Preencha os lotes da tinta, confira as condições climáticas antes de aplicar e registe as medições de camada (µm) para gerar o PDF e liberar a peça.
          </span>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '18px' }}>
          
          {/* BLOCO 1: PROCESSO E PRODUTO */}
          <div style={{ padding: '16px', backgroundColor: '#f8fafc', borderRadius: '12px', border: '1px solid #e2e8f0' }}>
            <h4 style={{ margin: '0 0 12px 0', color: '#334155', fontSize: '14px', display: 'flex', alignItems: 'center', gap: '6px' }}>
              <PaintBucket size={16} color="#3b82f6"/> 1. Processo, Preparação e Lotes
            </h4>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '12px', marginBottom: '12px' }}>
              <Input label="Substrato (Material)" value={substrato} onChange={e => setSubstrato(e.target.value)} />
              <Input label="Preparação da Superfície" value={preparacao} onChange={e => setPreparacao(e.target.value)} />
              <Input label="Método de Aplicação" value={formaAplicacao} onChange={e => setFormaAplicacao(e.target.value)} />
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: '12px', marginBottom: '12px' }}>
              <Input label="Lote A (Tinta / Base)" value={loteA} onChange={e => setLoteA(e.target.value)} placeholder="Ex: 3843488" />
              <Input label="Lote B (Catalisador)" value={loteB} onChange={e => setLoteB(e.target.value)} placeholder="Ex: 3847324" />
              <Input label="Diluição (%)" value={diluicao} onChange={e => setDiluicao(e.target.value)} />
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
              <Input label="Hora de Início" type="time" value={horaInicio} onChange={e => setHoraInicio(e.target.value)} />
              <Input label="Hora de Término" type="time" value={horaFim} onChange={e => setHoraFim(e.target.value)} />
            </div>
          </div>

          {/* BLOCO 2: CONDIÇÕES CLIMÁTICAS + LEGENDA */}
          <div style={{ backgroundColor: '#f0fdf4', padding: '16px', borderRadius: '12px', border: '1px solid #bbf7d0' }}>
            <h4 style={{ margin: '0 0 12px 0', color: '#166534', fontSize: '14px', display: 'flex', alignItems: 'center', gap: '6px' }}>
              <Thermometer size={16} color="#16a34a"/> 2. Condições Climáticas (Termo-Higrômetro)
            </h4>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(120px, 1fr))', gap: '12px', marginBottom: '14px' }}>
              <Input 
                label="URA (%)" 
                type="text"
                inputMode="decimal"
                placeholder="Ex: 65"
                value={ura} 
                onChange={e => setUra(limparNumeroDecimal(e.target.value))} 
              />
              <Input 
                label="Ta (°C)" 
                type="text"
                inputMode="decimal"
                placeholder="Ex: 25.5"
                value={ta} 
                onChange={e => setTa(limparNumeroDecimal(e.target.value))} 
              />
              <Input 
                label="Ts (°C)" 
                type="text"
                inputMode="decimal"
                placeholder="Ex: 28.0"
                value={ts} 
                onChange={e => setTs(limparNumeroDecimal(e.target.value))} 
              />
              <Input 
                label="Td (°C)" 
                type="text"
                inputMode="decimal"
                placeholder="Ex: 18.2"
                value={td} 
                onChange={e => setTd(limparNumeroDecimal(e.target.value))} 
              />
              
              {/* Campo calculado automaticamente */}
              <div style={{ display: 'flex', flexDirection: 'column', justifyContent: 'flex-end' }}>
                <label style={{ fontSize: '12px', fontWeight: 'bold', color: alertaOrvalho ? '#b91c1c' : '#166534', marginBottom: '6px' }}>
                  Ts - Td (°C)
                </label>
                <input 
                  value={diferencaTsTd ? `${diferencaTsTd} °C` : '--'} 
                  readOnly 
                  style={{ 
                    padding: '10px 12px', 
                    borderRadius: '8px', 
                    border: `1px solid ${alertaOrvalho ? '#fca5a5' : '#86efac'}`, 
                    backgroundColor: alertaOrvalho ? '#fee2e2' : '#dcfce7', 
                    color: alertaOrvalho ? '#991b1b' : '#14532d',
                    fontWeight: '800',
                    textAlign: 'center',
                    outline: 'none'
                  }} 
                />
              </div>
            </div>

            {/* LEGENDA TÉCNICA DO CLIMA */}
            <div style={{ backgroundColor: 'rgba(255, 255, 255, 0.85)', padding: '12px', borderRadius: '8px', border: '1px solid #bbf7d0', fontSize: '12px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontWeight: 'bold', color: '#166534', marginBottom: '6px' }}>
                <Info size={14} /> Legenda das Siglas Climáticas:
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: '6px', color: '#334155' }}>
                <span><strong>• URA (%):</strong> Umidade Relativa do Ar (ideal &lt; 85%)</span>
                <span><strong>• Ta (°C):</strong> Temperatura Ambiente</span>
                <span><strong>• Ts (°C):</strong> Temperatura do Substrato (superfície da peça)</span>
                <span><strong>• Td (°C):</strong> Temperatura do Ponto de Orvalho</span>
              </div>
              <div style={{ marginTop: '8px', paddingTop: '6px', borderTop: '1px dashed #cbd5e1', fontSize: '11px', color: alertaOrvalho ? '#dc2626' : '#15803d', fontWeight: 'bold' }}>
                {alertaOrvalho 
                  ? '⚠️ ALERTA DE CONDENSAÇÃO: Diferença (Ts - Td) menor que 3,0°C! Não é recomendado pintar.' 
                  : '✅ Regra de Aprovação: Ts deve estar pelo menos 3,0°C acima de Td (Ts - Td ≥ 3°C).'}
              </div>
            </div>
          </div>

          {/* BLOCO 3: MEDIÇÕES DE CAMADA + LEGENDA */}
          <div style={{ backgroundColor: '#eff6ff', padding: '16px', borderRadius: '12px', border: '1px solid #bfdbfe' }}>
            <h4 style={{ margin: '0 0 12px 0', color: '#1e40af', fontSize: '14px', display: 'flex', alignItems: 'center', gap: '6px' }}>
              <Layers size={16} color="#2563eb"/> 3. Medições de Perfil e Camada (µm)
            </h4>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))', gap: '12px', marginBottom: '14px' }}>
              <Input label="Rugosidade (µm)" type="text" inputMode="decimal" value={rugosidade} onChange={e => setRugosidade(limparNumeroDecimal(e.target.value))} placeholder="Ex: 60" />
              <Input label="EPU 1 (µm) *" type="text" inputMode="decimal" value={epu1} onChange={e => setEpu1(limparNumeroDecimal(e.target.value))} placeholder="Ex: 150" />
              <Input label="EPU 2 (µm)" type="text" inputMode="decimal" value={epu2} onChange={e => setEpu2(limparNumeroDecimal(e.target.value))} placeholder="Ex: 150" />
              <Input label="EPS Final (µm) *" type="text" inputMode="decimal" value={eps} onChange={e => setEps(limparNumeroDecimal(e.target.value))} placeholder="Ex: 120" />
            </div>

            {/* LEGENDA TÉCNICA DAS MEDIÇÕES */}
            <div style={{ backgroundColor: 'rgba(255, 255, 255, 0.85)', padding: '12px', borderRadius: '8px', border: '1px solid #bfdbfe', fontSize: '12px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontWeight: 'bold', color: '#1e40af', marginBottom: '6px' }}>
                <Info size={14} /> Legenda das Medições:
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: '6px', color: '#334155' }}>
                <span><strong>• Rugosidade:</strong> Perfil de ancoragem após jateamento (em micrômetros - µm)</span>
                <span><strong>• EPU 1 / EPU 2:</strong> Espessura de Película Úmida (medida com pente logo após aplicar)</span>
                <span><strong>• EPS Final:</strong> Espessura de Película Seca (medida com aparelho após cura/secagem)</span>
                <span><strong>• Campos com (*):</strong> Preenchimento obrigatório para liberar a peça</span>
              </div>
            </div>
          </div>

          {/* BLOCO 4: OBSERVAÇÕES */}
          <div>
            <label style={{ fontSize: '13px', fontWeight: 'bold', color: '#475569', display: 'block', marginBottom: '6px' }}>4. Observações Visuais / Secagem</label>
            <textarea 
              value={observacoes} 
              onChange={e => setObservacoes(e.target.value)} 
              placeholder="Registe detalhes sobre alastramento, brilho, retoques ou condições de secagem..."
              style={{ width: '100%', padding: '12px', borderRadius: '8px', border: '1px solid #cbd5e1', minHeight: '70px', fontFamily: 'inherit', boxSizing: 'border-box' }} 
            />
          </div>

          {/* BOTÃO DE SUBMISSÃO */}
          <Button onClick={salvarEAvancar} style={{ height: '52px', backgroundColor: '#10b981', fontSize: '16px', fontWeight: 'bold', marginTop: '6px', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px' }}>
            <CheckCircle size={20} /> Gravar Qualidade, Gerar PDF e Enviar ao Galpão
          </Button>

        </div>
      </div>
    </div>
  );
}