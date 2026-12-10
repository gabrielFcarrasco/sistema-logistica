// src/pages/Orcamentos.tsx
import { useState, useEffect } from 'react';
import { useOutletContext } from 'react-router-dom';
import { collection, onSnapshot, query, where, addDoc, serverTimestamp, doc, updateDoc } from 'firebase/firestore';
import { db } from '../services/firebase';
import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";
import logoCarvalho from '../assets/logopdf.png';

import { 
  FileSignature, CheckCircle2, AlertCircle, 
  Plus, Trash2, Calculator, Download, Briefcase, Users, Edit3, X,
  Percent, DollarSign, Copy, Search, Clock, CreditCard, Truck, Loader2
} from 'lucide-react';
import Button from '../components/ui/Button';
import Input from '../components/ui/Input';

interface ItemOrcamento {
  quantidade: number;
  unidade?: string;
  descricao: string;
  valorUnitario: number;
  descontoItem?: number;
}

type StatusOrcamento = 'Pendente' | 'Em Negociação' | 'Aprovado' | 'Recusado';

export default function Orcamentos() {
  const outletContext = useOutletContext<{ setorAtivo?: string } | null>();
  const setorAtivo = outletContext?.setorAtivo || 'geral';

  const [abaAtiva, setAbaAtiva] = useState<'novo' | 'historico'>('novo');
  const [notificacao, setNotificacao] = useState<{msg: string, tipo: 'sucesso' | 'erro'} | null>(null);
  const [salvando, setSalvando] = useState(false);

  // Controle de Edição
  const [orcamentoEditandoId, setOrcamentoEditandoId] = useState<string | null>(null);

  // Estados do Formulário do Cliente
  const [clientesSalvos, setClientesSalvos] = useState<any[]>([]);
  const [clienteNome, setClienteNome] = useState('');
  const [clienteDoc, setClienteDoc] = useState(''); 
  const [clienteResponsavel, setClienteResponsavel] = useState('');
  const [clienteContato, setClienteContato] = useState('');

  // Estados Comerciais Completos
  const [statusOrcamento, setStatusOrcamento] = useState<StatusOrcamento>('Pendente');
  const [validadeDias, setValidadeDias] = useState<number>(15);
  const [formaPagamento, setFormaPagamento] = useState('A combinar / 30 DDL');
  const [tipoFrete, setTipoFrete] = useState('CIF (Incluso / Entrega própria)');
  const [prazoEntrega, setPrazoEntrega] = useState('');
  const [observacoes, setObservacoes] = useState('');

  // Estados de Desconto Geral
  const [descontoTipo, setDescontoTipo] = useState<'percentual' | 'valor'>('percentual');
  const [descontoValor, setDescontoValor] = useState<number>(0);

  // Carrinho de Itens
  const [itens, setItens] = useState<ItemOrcamento[]>([
    { quantidade: 1, unidade: 'UN', descricao: '', valorUnitario: 0, descontoItem: 0 }
  ]);

  // Histórico e Filtros
  const [historicoOrcamentos, setHistoricoOrcamentos] = useState<any[]>([]);
  const [buscaHistorico, setBuscaHistorico] = useState('');
  const [filtroStatus, setFiltroStatus] = useState<string>('TODOS');

  const avisar = (msg: string, tipo: 'sucesso' | 'erro' = 'sucesso') => {
    setNotificacao({ msg, tipo });
    setTimeout(() => setNotificacao(null), 5000);
  };

  useEffect(() => {
    const qOrcamentos = outletContext?.setorAtivo
      ? query(collection(db, 'orcamentos'), where('setorId', '==', outletContext.setorAtivo))
      : query(collection(db, 'orcamentos'));

    const unsubOrcamentos = onSnapshot(qOrcamentos, (snap) => {
      const lista = snap.docs.map(d => ({ id: d.id, ...d.data() }));
      lista.sort((a: any, b: any) => (b.dataEmissao?.toMillis?.() || 0) - (a.dataEmissao?.toMillis?.() || 0));
      setHistoricoOrcamentos(lista);
    }, (err) => {
      console.error("Erro ao carregar orçamentos:", err);
    });

    const unsubClientes = onSnapshot(collection(db, 'clientes'), (snap) => {
      setClientesSalvos(snap.docs.map(d => ({ id: d.id, ...d.data() })));
    }, (err) => {
      console.error("Erro ao carregar clientes:", err);
    });

    return () => { unsubOrcamentos(); unsubClientes(); };
  }, [outletContext?.setorAtivo]);

  const handleNomeClienteChange = (nomeDigitado: string) => {
    setClienteNome(nomeDigitado);

    const clienteEncontrado = clientesSalvos.find(c => (c.nome || '').toLowerCase() === nomeDigitado.toLowerCase());

    if (clienteEncontrado) {
      setClienteDoc(clienteEncontrado.documento || '');
      setClienteResponsavel(clienteEncontrado.responsavel || '');
      setClienteContato(clienteEncontrado.contato || '');
    } else if (nomeDigitado.toLowerCase() === 'hyundai rotem brasil') {
      setClienteDoc('17.866.875/0004-16');
      setClienteResponsavel('Setor de Compras');
      setClienteContato('Comprador Oficial');
    }
  };

  const adicionarItem = () => setItens([
    ...itens, 
    { quantidade: 1, unidade: 'UN', descricao: '', valorUnitario: 0, descontoItem: 0 }
  ]);
  
  const removerItem = (index: number) => setItens(itens.filter((_, i) => i !== index));
  
  const atualizarItem = (index: number, campo: keyof ItemOrcamento, valor: any) => {
    const novos = [...itens];
    novos[index] = { ...novos[index], [campo]: valor };
    setItens(novos);
  };

  const calcularTotalLinha = (item: ItemOrcamento) => {
    const qtd = Number(item.quantidade) || 0;
    const unit = Number(item.valorUnitario) || 0;
    const descPct = Number(item.descontoItem) || 0;
    const bruto = qtd * unit;
    const desc = descPct > 0 ? (bruto * (descPct / 100)) : 0;
    return Math.max(0, bruto - desc);
  };

  const calcularSubtotal = () => itens.reduce((acc, item) => acc + calcularTotalLinha(item), 0);

  const calcularValorDescontoGeral = () => {
    const subtotal = calcularSubtotal();
    const val = Number(descontoValor) || 0;
    if (val <= 0) return 0;
    if (descontoTipo === 'percentual') {
      const pct = Math.min(100, val);
      return subtotal * (pct / 100);
    }
    return Math.min(subtotal, val);
  };

  const calcularTotalGeral = () => Math.max(0, calcularSubtotal() - calcularValorDescontoGeral());

  const formatarMoeda = (valor: number) => (Number(valor) || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

  const prepararNovoOrcamento = () => {
    setOrcamentoEditandoId(null);
    setClienteNome(''); 
    setClienteDoc(''); 
    setClienteResponsavel('');
    setClienteContato(''); 
    setStatusOrcamento('Pendente');
    setValidadeDias(15);
    setFormaPagamento('A combinar / 30 DDL');
    setTipoFrete('CIF (Incluso / Entrega própria)');
    setObservacoes(''); 
    setPrazoEntrega('');
    setDescontoTipo('percentual');
    setDescontoValor(0);
    setItens([{ quantidade: 1, unidade: 'UN', descricao: '', valorUnitario: 0, descontoItem: 0 }]);
    setAbaAtiva('novo');
  };

  const iniciarEdicao = (orcamento: any) => {
    setOrcamentoEditandoId(orcamento.id);
    setClienteNome(orcamento.clienteNome || '');
    setClienteDoc(orcamento.clienteDoc || '');
    setClienteResponsavel(orcamento.clienteResponsavel || '');
    setClienteContato(orcamento.clienteContato || '');
    setStatusOrcamento(orcamento.status || 'Pendente');
    setValidadeDias(orcamento.validadeDias ?? 15);
    setFormaPagamento(orcamento.formaPagamento || 'A combinar / 30 DDL');
    setTipoFrete(orcamento.tipoFrete || 'CIF (Incluso / Entrega própria)');
    setPrazoEntrega(orcamento.prazoEntrega || '');
    setObservacoes(orcamento.observacoes || '');
    setDescontoTipo(orcamento.descontoTipo || 'percentual');
    setDescontoValor(orcamento.descontoValor || 0);
    setItens(
      (orcamento.itens || [{ quantidade: 1, unidade: 'UN', descricao: '', valorUnitario: 0, descontoItem: 0 }]).map((i: any) => ({
        quantidade: Number(i.quantidade) || 1,
        unidade: i.unidade || 'UN',
        descricao: i.descricao || '',
        valorUnitario: Number(i.valorUnitario) || 0,
        descontoItem: Number(i.descontoItem) || 0
      }))
    );
    setAbaAtiva('novo');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const duplicarOrcamento = (orcamento: any) => {
    setOrcamentoEditandoId(null);
    setClienteNome(orcamento.clienteNome || '');
    setClienteDoc(orcamento.clienteDoc || '');
    setClienteResponsavel(orcamento.clienteResponsavel || '');
    setClienteContato(orcamento.clienteContato || '');
    setStatusOrcamento('Pendente');
    setValidadeDias(orcamento.validadeDias ?? 15);
    setFormaPagamento(orcamento.formaPagamento || 'A combinar / 30 DDL');
    setTipoFrete(orcamento.tipoFrete || 'CIF (Incluso / Entrega própria)');
    setPrazoEntrega(orcamento.prazoEntrega || '');
    setObservacoes(orcamento.observacoes || '');
    setDescontoTipo(orcamento.descontoTipo || 'percentual');
    setDescontoValor(orcamento.descontoValor || 0);
    setItens(
      (orcamento.itens || []).map((i: any) => ({
        quantidade: Number(i.quantidade) || 1,
        unidade: i.unidade || 'UN',
        descricao: i.descricao || '',
        valorUnitario: Number(i.valorUnitario) || 0,
        descontoItem: Number(i.descontoItem) || 0
      }))
    );
    setAbaAtiva('novo');
    window.scrollTo({ top: 0, behavior: 'smooth' });
    avisar("Orçamento duplicado! Ajuste os dados e salve.");
  };

  const alterarStatusRapido = async (id: string, novoStatus: StatusOrcamento) => {
    try {
      await updateDoc(doc(db, 'orcamentos', id), { 
        status: novoStatus,
        dataAtualizacao: serverTimestamp()
      });
      avisar(`Status atualizado para "${novoStatus}"!`);
    } catch (error: any) {
      console.error("Erro ao atualizar status:", error);
      avisar(`Erro ao atualizar status: ${error?.message || 'verifique permissões'}`, "erro");
    }
  };

  const gerarPDF = (dados: any) => {
    const docPdf = new jsPDF('p', 'mm', 'a4');
    const azulEscuro: [number, number, number] = [30, 41, 59];
    const dataObj = dados.dataEmissao?.toDate ? dados.dataEmissao.toDate() : new Date();
    const dataDoc = dataObj.toLocaleDateString('pt-BR');
    
    const diasVal = Number(dados.validadeDias) || 15;
    const dataValidadeObj = new Date(dataObj);
    dataValidadeObj.setDate(dataValidadeObj.getDate() + diasVal);
    const dataValidadeStr = dataValidadeObj.toLocaleDateString('pt-BR');

    const numeroOrcamento = dados.id ? dados.id.slice(-6).toUpperCase() : "NOVO";

    try { docPdf.addImage(logoCarvalho, 'PNG', 15, 10, 45, 15); } catch (e) {}
    docPdf.setFont("helvetica", "bold"); docPdf.setFontSize(17); docPdf.setTextColor(...azulEscuro);
    docPdf.text("PROPOSTA COMERCIAL", 105, 17, { align: 'center' });
    docPdf.setFontSize(9.5); docPdf.setTextColor(71, 85, 105);
    docPdf.text(`Orçamento Nº: ${numeroOrcamento}`, 195, 14, { align: 'right' });
    docPdf.text(`Emissão: ${dataDoc}`, 195, 19, { align: 'right' });
    docPdf.text(`Validade: ${diasVal} dias (até ${dataValidadeStr})`, 195, 24, { align: 'right' });

    docPdf.setFontSize(8.5); docPdf.setTextColor(100, 100, 100);
    docPdf.text("CARVALHO FUNILARIA E PINTURAS LTDA", 195, 29, { align: 'right' });
    docPdf.text("CNPJ: 31.362.302/0001-33 | Tel: (16) 99720-2288", 195, 33, { align: 'right' });
    docPdf.text("Av. Hermínio Cristóvão, 717 - III Dist. Industrial - Américo Brasiliense/SP", 195, 37, { align: 'right' }); 

    docPdf.setLineWidth(0.5); docPdf.setDrawColor(203, 213, 225); docPdf.line(15, 41, 195, 41);

    docPdf.setFillColor(241, 245, 249); docPdf.rect(15, 45, 180, 28, "F");
    docPdf.setFontSize(9); docPdf.setTextColor(15, 23, 42);
    docPdf.setFont("helvetica", "bold"); docPdf.text("DADOS DO CLIENTE", 18, 50);
    docPdf.setFont("helvetica", "normal");
    docPdf.text(`Razão Social / Nome: ${dados.clienteNome}`, 18, 56);
    docPdf.text(`CNPJ / CPF: ${dados.clienteDoc || 'Não informado'}`, 18, 61);
    docPdf.text(`A/C (Comprador / Contato): ${dados.clienteResponsavel || 'Não informado'}`, 18, 66);
    docPdf.text(`Telefone / E-mail: ${dados.clienteContato || 'Não informado'}`, 18, 71);

    const temDescontoPorItem = dados.itens.some((i: any) => Number(i.descontoItem) > 0);

    const headTabela = temDescontoPorItem
      ? [["QTD", "UN", "DESCRIÇÃO DO PRODUTO / SERVIÇO", "V. UNIT.", "DESC.", "V. TOTAL"]]
      : [["QTD", "UN", "DESCRIÇÃO DO PRODUTO / SERVIÇO", "V. UNITÁRIO", "V. TOTAL"]];

    const bodyTabela = dados.itens.map((i: any) => {
      const totalItem = calcularTotalLinha(i);
      if (temDescontoPorItem) {
        return [
          `${i.quantidade}`,
          i.unidade || 'UN',
          i.descricao,
          formatarMoeda(i.valorUnitario),
          i.descontoItem > 0 ? `${i.descontoItem}%` : '-',
          formatarMoeda(totalItem)
        ];
      }
      return [
        `${i.quantidade}`,
        i.unidade || 'UN',
        i.descricao,
        formatarMoeda(i.valorUnitario),
        formatarMoeda(totalItem)
      ];
    });

    const columnStylesTabela: any = temDescontoPorItem
      ? {
          0: { halign: 'center', cellWidth: 13 },
          1: { halign: 'center', cellWidth: 13 },
          2: { cellWidth: 79 },
          3: { halign: 'right', cellWidth: 27 },
          4: { halign: 'center', cellWidth: 18 },
          5: { halign: 'right', cellWidth: 30 }
        }
      : {
          0: { halign: 'center', cellWidth: 14 },
          1: { halign: 'center', cellWidth: 14 },
          2: { cellWidth: 87 },
          3: { halign: 'right', cellWidth: 32 },
          4: { halign: 'right', cellWidth: 33 }
        };

    const renderTable = typeof autoTable === 'function' ? autoTable : (autoTable as any).default;
    renderTable(docPdf, {
      startY: 78,
      head: headTabela,
      body: bodyTabela,
      theme: 'grid',
      headStyles: { fillColor: [30, 41, 59], textColor: [255, 255, 255], halign: 'center', fontSize: 8.5 },
      columnStyles: columnStylesTabela,
      styles: { fontSize: 8.5, cellPadding: 4 }
    });

    const finalY = (docPdf as any).lastAutoTable.finalY;

    const subtotalPdf = dados.subtotal ?? dados.itens.reduce((acc: number, i: any) => acc + calcularTotalLinha(i), 0);
    const valorDescontoPdf = dados.valorDescontoAplicado ?? 0;
    const totalFinalPdf = dados.total;

    let boxTotaisY = finalY + 5;
    if (valorDescontoPdf > 0) {
      docPdf.setFillColor(248, 250, 252);
      docPdf.rect(115, boxTotaisY, 80, 24, "F");
      
      docPdf.setFontSize(9); docPdf.setFont("helvetica", "normal"); docPdf.setTextColor(71, 85, 105);
      docPdf.text("Subtotal:", 120, boxTotaisY + 6);
      docPdf.text(formatarMoeda(subtotalPdf), 191, boxTotaisY + 6, { align: 'right' });

      const labelDesc = dados.descontoTipo === 'percentual' 
        ? `Desconto (${dados.descontoValor}%):` 
        : "Desconto Concedido:";
      docPdf.setTextColor(220, 38, 38);
      docPdf.text(labelDesc, 120, boxTotaisY + 12);
      docPdf.text(`- ${formatarMoeda(valorDescontoPdf)}`, 191, boxTotaisY + 12, { align: 'right' });

      docPdf.setFontSize(11); docPdf.setFont("helvetica", "bold"); docPdf.setTextColor(15, 23, 42);
      docPdf.text("TOTAL LÍQUIDO:", 120, boxTotaisY + 20);
      docPdf.setTextColor(22, 163, 74);
      docPdf.text(formatarMoeda(totalFinalPdf), 191, boxTotaisY + 20, { align: 'right' });
      boxTotaisY += 28;
    } else {
      docPdf.setFillColor(241, 245, 249);
      docPdf.rect(120, boxTotaisY, 75, 12, "F");
      docPdf.setFontSize(11); docPdf.setFont("helvetica", "bold"); docPdf.setTextColor(15, 23, 42);
      docPdf.text("TOTAL GERAL:", 125, boxTotaisY + 8);
      docPdf.setTextColor(22, 163, 74); 
      docPdf.text(formatarMoeda(totalFinalPdf), 191, boxTotaisY + 8, { align: 'right' });
      boxTotaisY += 16;
    }

    docPdf.setTextColor(15, 23, 42);
    docPdf.setFontSize(10); docPdf.setFont("helvetica", "bold");
    docPdf.text("CONDIÇÕES COMERCIAIS E OBSERVAÇÕES", 15, boxTotaisY + 6);
    docPdf.setFont("helvetica", "normal"); docPdf.setFontSize(9);

    let currentY = boxTotaisY + 12;

    if (dados.formaPagamento) {
      docPdf.text(`• Condição de Pagamento: ${dados.formaPagamento}`, 15, currentY);
      currentY += 5.5;
    }

    if (dados.prazoEntrega) {
      docPdf.text(`• Prazo de Entrega / Execução: ${dados.prazoEntrega}`, 15, currentY);
      currentY += 5.5;
    }

    if (dados.tipoFrete) {
      docPdf.text(`• Modalidade de Frete: ${dados.tipoFrete}`, 15, currentY);
      currentY += 5.5;
    }

    if (dados.observacoes) {
      currentY += 2;
      const splitObs = docPdf.splitTextToSize(`Obs.: ${dados.observacoes}`, 180);
      docPdf.text(splitObs, 15, currentY);
    }

    const yAssinatura = 265;
    docPdf.setDrawColor(100, 116, 139); docPdf.setLineWidth(0.4);
    docPdf.line(25, yAssinatura, 95, yAssinatura);
    docPdf.line(115, yAssinatura, 185, yAssinatura);
    docPdf.setFontSize(8.5); docPdf.setFont("helvetica", "bold"); docPdf.setTextColor(51, 65, 85);
    docPdf.text("Carvalho Funilaria e Pinturas LTDA", 60, yAssinatura + 5, { align: 'center' });
    docPdf.text("De Acordo / Aprovação do Cliente", 150, yAssinatura + 5, { align: 'center' });

    docPdf.save(`Orcamento_Carvalho_${numeroOrcamento}.pdf`);
  };

  const salvarEGerarOrcamento = async (e: React.FormEvent) => {
    e.preventDefault();
    if (salvando) return;

    if (!clienteNome.trim()) {
      return avisar("Preencha a Razão Social ou Nome do cliente.", "erro");
    }

    const itemInvalido = itens.find(i => !i.descricao.trim() || Number(i.quantidade) <= 0 || Number(i.valorUnitario) <= 0);
    if (itemInvalido) {
      return avisar("Preencha a descrição, quantidade e valor unitário maior que zero em todos os itens.", "erro");
    }

    setSalvando(true);

    try {
      const subtotal = calcularSubtotal();
      const valorDescontoAplicado = calcularValorDescontoGeral();
      const total = calcularTotalGeral();

      // Sanitiza os itens para garantir que nenhum campo seja undefined no Firestore
      const itensLimpos = itens.map(i => ({
        quantidade: Number(i.quantidade) || 1,
        unidade: i.unidade || 'UN',
        descricao: i.descricao.trim(),
        valorUnitario: Number(i.valorUnitario) || 0,
        descontoItem: Number(i.descontoItem) || 0
      }));

      const dadosBase = {
        setorId: setorAtivo || 'geral',
        clienteNome: clienteNome.trim(),
        clienteDoc: (clienteDoc || '').trim(),
        clienteResponsavel: (clienteResponsavel || '').trim(),
        clienteContato: (clienteContato || '').trim(),
        status: statusOrcamento || 'Pendente',
        validadeDias: Number(validadeDias) || 15,
        formaPagamento: (formaPagamento || '').trim(),
        tipoFrete: (tipoFrete || '').trim(),
        prazoEntrega: (prazoEntrega || '').trim(),
        observacoes: (observacoes || '').trim(),
        descontoTipo: descontoTipo || 'percentual',
        descontoValor: Number(descontoValor) || 0,
        valorDescontoAplicado: Number(valorDescontoAplicado) || 0,
        subtotal: Number(subtotal) || 0,
        itens: itensLimpos,
        total: Number(total) || 0
      };

      let orcamentoIdParaPDF = orcamentoEditandoId;
      let dataOriginalParaPDF = new Date();

      if (orcamentoEditandoId) {
        const docRef = doc(db, 'orcamentos', orcamentoEditandoId);
        await updateDoc(docRef, {
          ...dadosBase,
          dataAtualizacao: serverTimestamp()
        });

        const orcOriginal = historicoOrcamentos.find(o => o.id === orcamentoEditandoId);
        if (orcOriginal && orcOriginal.dataEmissao?.toDate) {
          dataOriginalParaPDF = orcOriginal.dataEmissao.toDate();
        }

        avisar("Orçamento atualizado com sucesso!");
      } else {
        const docRef = await addDoc(collection(db, 'orcamentos'), {
          ...dadosBase,
          dataEmissao: serverTimestamp()
        });
        orcamentoIdParaPDF = docRef.id;
        avisar("Orçamento salvo e PDF gerado!");
      }

      // Salva / Atualiza carteira de clientes em bloco isolado para não bloquear o orçamento se falhar
      try {
        const clienteExistente = clientesSalvos.find(c => (c.nome || '').toLowerCase() === clienteNome.trim().toLowerCase());
        if (!clienteExistente) {
          await addDoc(collection(db, 'clientes'), {
            nome: clienteNome.trim(),
            documento: (clienteDoc || '').trim(),
            responsavel: (clienteResponsavel || '').trim(),
            contato: (clienteContato || '').trim(),
            createdAt: serverTimestamp()
          });
        } else if (
          (clienteExistente.documento || '') !== (clienteDoc || '').trim() ||
          (clienteExistente.contato || '') !== (clienteContato || '').trim() ||
          (clienteExistente.responsavel || '') !== (clienteResponsavel || '').trim()
        ) {
          await updateDoc(doc(db, 'clientes', clienteExistente.id), {
            documento: (clienteDoc || '').trim(),
            responsavel: (clienteResponsavel || '').trim(),
            contato: (clienteContato || '').trim()
          });
        }
      } catch (errCliente) {
        console.warn("Aviso ao sincronizar cliente:", errCliente);
      }

      // Gera o PDF em bloco isolado para que qualquer falha de imagem/fonte não impeça de fechar o formulário
      try {
        gerarPDF({ 
          id: orcamentoIdParaPDF, 
          ...dadosBase, 
          dataEmissao: { toDate: () => dataOriginalParaPDF } 
        });
      } catch (errPdf) {
        console.error("Erro ao gerar PDF:", errPdf);
        avisar("Orçamento salvo no banco, mas houve erro ao gerar o PDF.", "erro");
      }

      prepararNovoOrcamento();
      setAbaAtiva('historico');

    } catch (error: any) {
      console.error("Erro completo ao salvar orçamento:", error);
      avisar(`Erro ao salvar: ${error?.message || 'Verifique sua conexão ou permissões do Firestore.'}`, "erro");
    } finally {
      setSalvando(false);
    }
  };

  const orcamentosFiltrados = historicoOrcamentos.filter(orc => {
    const matchTexto = 
      (orc.clienteNome || '').toLowerCase().includes(buscaHistorico.toLowerCase()) ||
      orc.id.toLowerCase().includes(buscaHistorico.toLowerCase());
    const statusAtual = orc.status || 'Pendente';
    const matchStatus = filtroStatus === 'TODOS' || statusAtual === filtroStatus;
    return matchTexto && matchStatus;
  });

  const totalAprovado = historicoOrcamentos
    .filter(o => o.status === 'Aprovado')
    .reduce((acc, o) => acc + (Number(o.total) || 0), 0);

  const totalEmAberto = historicoOrcamentos
    .filter(o => !o.status || o.status === 'Pendente' || o.status === 'Em Negociação')
    .reduce((acc, o) => acc + (Number(o.total) || 0), 0);

  const corBadgeStatus = (status?: string) => {
    switch (status) {
      case 'Aprovado': return { bg: '#dcfce7', text: '#166534', border: '#86efac' };
      case 'Em Negociação': return { bg: '#fef3c7', text: '#92400e', border: '#fcd34d' };
      case 'Recusado': return { bg: '#fee2e2', text: '#991b1b', border: '#fca5a5' };
      default: return { bg: '#e0f2fe', text: '#075985', border: '#7dd3fc' };
    }
  };

  return (
    <div style={{ maxWidth: '1050px', margin: '0 auto', padding: '15px', paddingBottom: '80px' }}>

      {notificacao && (
        <div style={{ position: 'fixed', top: '20px', left: '50%', transform: 'translateX(-50%)', zIndex: 12000, backgroundColor: notificacao.tipo === 'sucesso' ? '#10b981' : '#ef4444', color: 'white', padding: '12px 24px', borderRadius: '50px', boxShadow: '0 10px 25px rgba(0,0,0,0.2)', display: 'flex', alignItems: 'center', gap: '10px', fontWeight: 'bold', maxWidth: '90vw' }}>
          {notificacao.tipo === 'sucesso' ? <CheckCircle2 size={20} /> : <AlertCircle size={20} />} {notificacao.msg}
        </div>
      )}

      <div style={{ marginBottom: '25px' }}>
        <h1 style={{ fontSize: '24px', color: '#1e293b', margin: '0 0 5px 0', fontWeight: '800', display: 'flex', alignItems: 'center', gap: '10px' }}>
          <FileSignature color="#3b82f6" /> Orçamentos e Propostas
        </h1>
        <p style={{ margin: 0, fontSize: '13px', color: '#64748b' }}>Crie propostas comerciais completas com descontos, condições comerciais e acompanhamento de aprovação.</p>
      </div>

      <div style={{ display: 'flex', gap: '10px', marginBottom: '25px', flexWrap: 'wrap' }}>
        <Button type="button" onClick={prepararNovoOrcamento} style={{ flex: 1, backgroundColor: abaAtiva === 'novo' ? '#3b82f6' : '#e2e8f0', color: abaAtiva === 'novo' ? 'white' : '#475569' }}>
          <Plus size={18} style={{marginRight: '5px'}}/> {orcamentoEditandoId ? 'Editando Proposta' : 'Novo Orçamento'}
        </Button>
        <Button type="button" onClick={() => setAbaAtiva('historico')} style={{ flex: 1, backgroundColor: abaAtiva === 'historico' ? '#1e293b' : '#e2e8f0', color: abaAtiva === 'historico' ? 'white' : '#475569' }}>
          <Briefcase size={18} style={{marginRight: '5px'}}/> Histórico de Propostas ({historicoOrcamentos.length})
        </Button>
      </div>

      {abaAtiva === 'novo' && (
        <form onSubmit={salvarEGerarOrcamento} noValidate style={{ backgroundColor: 'white', padding: '25px', borderRadius: '16px', boxShadow: '0 4px 6px -1px rgba(0,0,0,0.05)', border: orcamentoEditandoId ? '2px solid #f59e0b' : '1px solid #e2e8f0' }}>

          {orcamentoEditandoId && (
            <div style={{ backgroundColor: '#fffbeb', border: '1px dashed #fcd34d', padding: '15px', borderRadius: '12px', marginBottom: '20px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', color: '#b45309', fontWeight: 'bold' }}>
                <Edit3 size={18} /> Editando Orçamento Nº {orcamentoEditandoId.slice(-6).toUpperCase()}
              </div>
              <Button type="button" onClick={prepararNovoOrcamento} style={{ backgroundColor: '#fef2f2', color: '#ef4444', border: '1px solid #fca5a5', fontSize: '12px', padding: '6px 12px', height: 'auto' }}>
                <X size={14} style={{ marginRight: '4px' }}/> Cancelar Edição
              </Button>
            </div>
          )}

          {/* 1. DADOS DO CLIENTE */}
          <h3 style={{ fontSize: '15px', color: '#1e293b', margin: '0 0 15px 0', borderBottom: '2px solid #f1f5f9', paddingBottom: '10px', display: 'flex', alignItems: 'center', gap: '6px' }}>
            <Users size={18} color="#3b82f6"/> 1. Dados do Cliente
          </h3>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '15px', marginBottom: '30px' }}>
            <div>
              <label style={{ fontSize: '13px', color: '#64748b', fontWeight: 'bold', display: 'block', marginBottom: '5px' }}>Razão Social / Nome *</label>
              <input 
                list="lista-clientes"
                value={clienteNome} 
                onChange={e => handleNomeClienteChange(e.target.value)}
                placeholder="Digite para buscar ou adicionar..." 
                style={{ width: '100%', padding: '12px', borderRadius: '8px', border: '1px solid #cbd5e1', outline: 'none', boxSizing: 'border-box' }}
              />
              <datalist id="lista-clientes">
                <option value="Hyundai Rotem Brasil" />
                {clientesSalvos.map(c => <option key={c.id} value={c.nome} />)}
              </datalist>
            </div>

            <Input label="CNPJ / CPF" placeholder="00.000.000/0001-00" value={clienteDoc} onChange={e => setClienteDoc(e.target.value)} />
            <Input label="A/C (Comprador / Responsável)" placeholder="Ex: João Silva (Compras)" value={clienteResponsavel} onChange={e => setClienteResponsavel(e.target.value)} />
            <Input label="Contato (E-mail ou WhatsApp)" placeholder="Ex: compras@empresa.com" value={clienteContato} onChange={e => setClienteContato(e.target.value)} />
          </div>

          {/* 2. ITENS E VALORES */}
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px', borderBottom: '2px solid #f1f5f9', paddingBottom: '10px' }}>
            <h3 style={{ fontSize: '15px', color: '#1e293b', margin: 0 }}>2. Itens e Serviços</h3>
            <button type="button" onClick={adicionarItem} style={{ backgroundColor: '#e0e7ff', color: '#4f46e5', border: 'none', padding: '8px 14px', borderRadius: '8px', fontSize: '12px', fontWeight: 'bold', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '5px' }}>
              <Plus size={14}/> Adicionar Item
            </button>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '12px', marginBottom: '25px' }}>
            {itens.map((item, index) => (
              <div key={index} style={{ display: 'flex', gap: '10px', alignItems: 'flex-end', backgroundColor: '#f8fafc', padding: '14px', borderRadius: '12px', border: '1px solid #e2e8f0', flexWrap: 'wrap' }}>
                <div style={{ width: '70px' }}>
                  <Input label="Qtd" type="number" min="0.01" step="0.01" value={item.quantidade} onChange={e => atualizarItem(index, 'quantidade', Number(e.target.value))} />
                </div>
                <div style={{ width: '80px' }}>
                  <label style={{ fontSize: '12px', color: '#64748b', fontWeight: 'bold', display: 'block', marginBottom: '5px' }}>Unid.</label>
                  <select 
                    value={item.unidade || 'UN'} 
                    onChange={e => atualizarItem(index, 'unidade', e.target.value)}
                    style={{ width: '100%', padding: '11px 6px', borderRadius: '8px', border: '1px solid #cbd5e1', backgroundColor: 'white', outline: 'none' }}
                  >
                    <option value="UN">UN</option>
                    <option value="CJ">CJ</option>
                    <option value="PÇ">PÇ</option>
                    <option value="KG">KG</option>
                    <option value="M²">M²</option>
                    <option value="HR">HR</option>
                    <option value="SV">SV</option>
                  </select>
                </div>
                <div style={{ flex: '1 1 220px' }}>
                  <Input label="Descrição do Serviço / Peça" placeholder="Ex: Pintura Poliuretano conforme especificação" value={item.descricao} onChange={e => atualizarItem(index, 'descricao', e.target.value)} />
                </div>
                <div style={{ width: '115px' }}>
                  <Input label="V. Unit. (R$)" type="number" step="0.01" placeholder="0.00" value={item.valorUnitario || ''} onChange={e => atualizarItem(index, 'valorUnitario', Number(e.target.value))} />
                </div>
                <div style={{ width: '90px' }}>
                  <Input label="Desc. (%)" type="number" min="0" max="100" step="0.1" placeholder="0%" value={item.descontoItem || ''} onChange={e => atualizarItem(index, 'descontoItem', Number(e.target.value))} />
                </div>
                <div style={{ width: '125px', padding: '9px 10px', backgroundColor: '#eff6ff', borderRadius: '8px', border: '1px solid #bfdbfe', textAlign: 'right' }}>
                  <span style={{ display: 'block', fontSize: '10px', color: '#64748b', fontWeight: 'bold', textTransform: 'uppercase' }}>Total Item</span>
                  <strong style={{ color: '#1d4ed8', fontSize: '14px' }}>{formatarMoeda(calcularTotalLinha(item))}</strong>
                </div>
                <button type="button" onClick={() => removerItem(index)} disabled={itens.length === 1} style={{ background: 'none', border: 'none', padding: '10px 4px', color: itens.length === 1 ? '#cbd5e1' : '#ef4444', cursor: itens.length === 1 ? 'not-allowed' : 'pointer' }} title="Remover item">
                  <Trash2 size={20}/>
                </button>
              </div>
            ))}
          </div>

          {/* 3. DESCONTO GERAL E RESUMO FINANCEIRO */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '20px', marginBottom: '30px', alignItems: 'stretch' }}>
            
            <div style={{ backgroundColor: '#fffbeb', padding: '18px', borderRadius: '14px', border: '1px solid #fde68a', display: 'flex', flexDirection: 'column', justifyContent: 'center' }}>
              <label style={{ fontSize: '13px', color: '#92400e', fontWeight: '800', display: 'flex', alignItems: 'center', gap: '6px', marginBottom: '10px' }}>
                <Percent size={16} /> Desconto Geral no Orçamento (Opcional)
              </label>
              <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
                <div style={{ display: 'flex', backgroundColor: 'white', borderRadius: '8px', border: '1px solid #fcd34d', overflow: 'hidden' }}>
                  <button
                    type="button"
                    onClick={() => setDescontoTipo('percentual')}
                    style={{ padding: '10px 12px', border: 'none', cursor: 'pointer', fontWeight: 'bold', fontSize: '13px', backgroundColor: descontoTipo === 'percentual' ? '#f59e0b' : 'transparent', color: descontoTipo === 'percentual' ? 'white' : '#78350f', display: 'flex', alignItems: 'center', gap: '4px' }}
                  >
                    <Percent size={14} /> %
                  </button>
                  <button
                    type="button"
                    onClick={() => setDescontoTipo('valor')}
                    style={{ padding: '10px 12px', border: 'none', cursor: 'pointer', fontWeight: 'bold', fontSize: '13px', backgroundColor: descontoTipo === 'valor' ? '#f59e0b' : 'transparent', color: descontoTipo === 'valor' ? 'white' : '#78350f', display: 'flex', alignItems: 'center', gap: '4px' }}
                  >
                    <DollarSign size={14} /> R$
                  </button>
                </div>

                <input
                  type="number"
                  step="0.01"
                  min="0"
                  max={descontoTipo === 'percentual' ? 100 : undefined}
                  value={descontoValor || ''}
                  onChange={e => setDescontoValor(Number(e.target.value))}
                  placeholder={descontoTipo === 'percentual' ? 'Ex: 5 (%)' : 'Ex: 250,00'}
                  style={{ flex: 1, padding: '10px 12px', borderRadius: '8px', border: '1px solid #fcd34d', outline: 'none', fontSize: '14px', fontWeight: 'bold', color: '#78350f' }}
                />
              </div>
              {calcularValorDescontoGeral() > 0 && (
                <span style={{ fontSize: '12px', color: '#b45309', marginTop: '8px', fontWeight: '600' }}>
                  Abatimento aplicado: <strong>- {formatarMoeda(calcularValorDescontoGeral())}</strong>
                </span>
              )}
            </div>

            <div style={{ backgroundColor: '#f0fdf4', padding: '18px 24px', borderRadius: '14px', border: '2px solid #bbf7d0', display: 'flex', flexDirection: 'column', justifyContent: 'center', gap: '6px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '13px', color: '#475569' }}>
                <span>Subtotal dos Itens:</span>
                <strong>{formatarMoeda(calcularSubtotal())}</strong>
              </div>
              {calcularValorDescontoGeral() > 0 && (
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '13px', color: '#dc2626' }}>
                  <span>Desconto ({descontoTipo === 'percentual' ? `${descontoValor}%` : 'Fixo'}):</span>
                  <strong>- {formatarMoeda(calcularValorDescontoGeral())}</strong>
                </div>
              )}
              <div style={{ borderTop: '1px dashed #86efac', paddingTop: '8px', marginTop: '4px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span style={{ fontSize: '14px', color: '#166534', fontWeight: '800' }}>TOTAL LÍQUIDO:</span>
                <strong style={{ fontSize: '24px', color: '#15803d' }}>{formatarMoeda(calcularTotalGeral())}</strong>
              </div>
            </div>

          </div>

          {/* 4. CONDIÇÕES COMERCIAIS E OBSERVAÇÕES */}
          <h3 style={{ fontSize: '15px', color: '#1e293b', margin: '0 0 15px 0', borderBottom: '2px solid #f1f5f9', paddingBottom: '10px' }}>3. Condições Comerciais e Prazos</h3>
          
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: '15px', marginBottom: '18px' }}>
            <div>
              <label style={{ fontSize: '12px', color: '#475569', fontWeight: 'bold', display: 'flex', alignItems: 'center', gap: '5px', marginBottom: '5px' }}>
                <CreditCard size={14} color="#3b82f6" /> Forma de Pagamento
              </label>
              <input
                list="formas-pagamento"
                value={formaPagamento}
                onChange={e => setFormaPagamento(e.target.value)}
                placeholder="Ex: 30/60 DDL via Boleto"
                style={{ width: '100%', padding: '11px', borderRadius: '8px', border: '1px solid #cbd5e1', outline: 'none', boxSizing: 'border-box' }}
              />
              <datalist id="formas-pagamento">
                <option value="À vista (PIX / Transferência)" />
                <option value="50% Entrada + 50% na Entrega" />
                <option value="28 DDL via Boleto / Faturamento" />
                <option value="30 DDL via Boleto / Faturamento" />
                <option value="30/60 DDL via Boleto / Faturamento" />
              </datalist>
            </div>

            <Input label="Prazo de Entrega / Execução" placeholder="Ex: 10 dias úteis após pedido" value={prazoEntrega} onChange={e => setPrazoEntrega(e.target.value)} />

            <div>
              <label style={{ fontSize: '12px', color: '#475569', fontWeight: 'bold', display: 'flex', alignItems: 'center', gap: '5px', marginBottom: '5px' }}>
                <Truck size={14} color="#3b82f6" /> Modalidade de Frete
              </label>
              <select
                value={tipoFrete}
                onChange={e => setTipoFrete(e.target.value)}
                style={{ width: '100%', padding: '11px', borderRadius: '8px', border: '1px solid #cbd5e1', backgroundColor: 'white', outline: 'none' }}
              >
                <option value="CIF (Incluso / Entrega própria)">CIF (Incluso / Entrega própria)</option>
                <option value="FOB (Por conta do cliente)">FOB (Por conta do cliente)</option>
                <option value="Retirada na fábrica (Américo Brasiliense)">Retirada na fábrica</option>
                <option value="Não se aplica (Serviço no local)">Não se aplica</option>
              </select>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
              <Input label="Validade (Dias)" type="number" min="1" value={validadeDias} onChange={e => setValidadeDias(Number(e.target.value))} />
              <div>
                <label style={{ fontSize: '12px', color: '#475569', fontWeight: 'bold', display: 'block', marginBottom: '5px' }}>Status</label>
                <select
                  value={statusOrcamento}
                  onChange={e => setStatusOrcamento(e.target.value as StatusOrcamento)}
                  style={{ width: '100%', padding: '11px 6px', borderRadius: '8px', border: '1px solid #cbd5e1', backgroundColor: 'white', outline: 'none', fontWeight: 'bold' }}
                >
                  <option value="Pendente">Pendente</option>
                  <option value="Em Negociação">Negociando</option>
                  <option value="Aprovado">Aprovado</option>
                  <option value="Recusado">Recusado</option>
                </select>
              </div>
            </div>
          </div>

          <div style={{ marginBottom: '22px' }}>
            <label style={{ fontSize: '13px', color: '#475569', fontWeight: 'bold', display: 'block', marginBottom: '5px' }}>Observações Técnicas / Comerciais (Aparecerão no PDF)</label>
            <textarea 
              rows={3} 
              value={observacoes} 
              onChange={e => setObservacoes(e.target.value)} 
              placeholder="Ex: Impostos inclusos. Material fornecido pelo cliente. Garantia de 12 meses contra defeitos de aplicação..." 
              style={{ width: '100%', padding: '12px', borderRadius: '8px', border: '1px solid #cbd5e1', outline: 'none', resize: 'vertical', fontFamily: 'inherit', boxSizing: 'border-box' }} 
            />
          </div>

          <Button 
            type="submit" 
            disabled={salvando}
            style={{ width: '100%', height: '55px', backgroundColor: salvando ? '#94a3b8' : (orcamentoEditandoId ? '#f59e0b' : '#3b82f6'), fontSize: '16px', fontWeight: 'bold', display: 'flex', justifyContent: 'center', alignItems: 'center', gap: '10px', cursor: salvando ? 'not-allowed' : 'pointer' }}
          >
            {salvando ? (
              <><Loader2 size={20} style={{ animation: 'spin 1s linear infinite' }}/> Salvando...</>
            ) : orcamentoEditandoId ? (
              <><Edit3 size={20}/> Atualizar Orçamento e Gerar PDF</>
            ) : (
              <><Calculator size={20}/> Salvar e Gerar PDF Oficial</>
            )}
          </Button>

        </form>
      )}

      {abaAtiva === 'historico' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
          
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '12px' }}>
            <div style={{ backgroundColor: 'white', padding: '16px 20px', borderRadius: '14px', border: '1px solid #bbf7d0' }}>
              <span style={{ fontSize: '11px', fontWeight: 'bold', color: '#166534', textTransform: 'uppercase' }}>Propostas Aprovadas</span>
              <strong style={{ display: 'block', fontSize: '22px', color: '#15803d', marginTop: '4px' }}>{formatarMoeda(totalAprovado)}</strong>
            </div>
            <div style={{ backgroundColor: 'white', padding: '16px 20px', borderRadius: '14px', border: '1px solid #bae6fd' }}>
              <span style={{ fontSize: '11px', fontWeight: 'bold', color: '#0369a1', textTransform: 'uppercase' }}>Em Aberto / Negociação</span>
              <strong style={{ display: 'block', fontSize: '22px', color: '#0284c7', marginTop: '4px' }}>{formatarMoeda(totalEmAberto)}</strong>
            </div>
          </div>

          <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', backgroundColor: 'white', padding: '12px', borderRadius: '12px', border: '1px solid #e2e8f0' }}>
            <div style={{ flex: 1, minWidth: '200px', display: 'flex', alignItems: 'center', gap: '8px', backgroundColor: '#f8fafc', padding: '0 12px', borderRadius: '8px', border: '1px solid #cbd5e1' }}>
              <Search size={16} color="#94a3b8" />
              <input
                type="text"
                placeholder="Buscar por cliente ou nº do orçamento..."
                value={buscaHistorico}
                onChange={e => setBuscaHistorico(e.target.value)}
                style={{ border: 'none', background: 'transparent', padding: '10px 0', outline: 'none', width: '100%', fontSize: '13px' }}
              />
            </div>
            <select
              value={filtroStatus}
              onChange={e => setFiltroStatus(e.target.value)}
              style={{ padding: '10px 14px', borderRadius: '8px', border: '1px solid #cbd5e1', backgroundColor: 'white', fontSize: '13px', fontWeight: 'bold', color: '#334155', outline: 'none' }}
            >
              <option value="TODOS">Todos os Status</option>
              <option value="Pendente">Pendente</option>
              <option value="Em Negociação">Em Negociação</option>
              <option value="Aprovado">Aprovado</option>
              <option value="Recusado">Recusado</option>
            </select>
          </div>

          {orcamentosFiltrados.length === 0 ? (
             <div style={{ textAlign: 'center', padding: '40px', backgroundColor: 'white', borderRadius: '16px', color: '#94a3b8' }}>Nenhum orçamento encontrado.</div>
          ) : (
            orcamentosFiltrados.map(orc => {
              const badge = corBadgeStatus(orc.status);
              return (
                <div key={orc.id} style={{ backgroundColor: 'white', padding: '20px', borderRadius: '14px', boxShadow: '0 2px 4px rgba(0,0,0,0.04)', borderLeft: `5px solid ${badge.border}`, display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '15px' }}>
                  <div style={{ flex: '1 1 280px' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap', marginBottom: '4px' }}>
                      <strong style={{ fontSize: '16px', color: '#1e293b' }}>{orc.clienteNome}</strong>
                      <select
                        value={orc.status || 'Pendente'}
                        onChange={e => alterarStatusRapido(orc.id, e.target.value as StatusOrcamento)}
                        style={{ backgroundColor: badge.bg, color: badge.text, border: `1px solid ${badge.border}`, borderRadius: '20px', padding: '3px 10px', fontSize: '11px', fontWeight: 'bold', cursor: 'pointer', outline: 'none' }}
                      >
                        <option value="Pendente">Pendente</option>
                        <option value="Em Negociação">Em Negociação</option>
                        <option value="Aprovado">Aprovado</option>
                        <option value="Recusado">Recusado</option>
                      </select>
                    </div>
                    <span style={{ fontSize: '12px', color: '#64748b', display: 'flex', alignItems: 'center', gap: '6px' }}>
                      <Clock size={12} /> Nº {orc.id.slice(-6).toUpperCase()} • {orc.dataEmissao?.toDate ? orc.dataEmissao.toDate().toLocaleDateString('pt-BR') : 'Hoje'}
                      {orc.formaPagamento ? ` • ${orc.formaPagamento}` : ''}
                    </span>
                    <div style={{ margin: '6px 0 0 0', fontSize: '13px', color: '#475569', display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
                      <span><strong>Total:</strong> <span style={{ color: '#15803d', fontWeight: '800' }}>{formatarMoeda(orc.total)}</span> ({orc.itens?.length} {orc.itens?.length === 1 ? 'item' : 'itens'})</span>
                      {orc.valorDescontoAplicado > 0 && (
                        <span style={{ fontSize: '11px', backgroundColor: '#fef3c7', color: '#92400e', padding: '2px 8px', borderRadius: '10px', fontWeight: 'bold' }}>
                          Desconto: -{formatarMoeda(orc.valorDescontoAplicado)}
                        </span>
                      )}
                    </div>
                  </div>

                  <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                    <Button type="button" onClick={() => duplicarOrcamento(orc)} style={{ backgroundColor: '#f8fafc', color: '#475569', border: '1px solid #cbd5e1', padding: '8px 12px' }} title="Duplicar Orçamento">
                      <Copy size={16} />
                    </Button>
                    <Button type="button" onClick={() => iniciarEdicao(orc)} style={{ backgroundColor: '#f1f5f9', color: '#475569', border: '1px solid #cbd5e1', padding: '8px 12px' }} title="Editar Orçamento">
                      <Edit3 size={16} />
                    </Button>
                    <Button type="button" onClick={() => gerarPDF(orc)} style={{ backgroundColor: '#e0e7ff', color: '#4f46e5', border: 'none', padding: '8px 14px', fontWeight: 'bold' }}>
                      <Download size={16} style={{marginRight: '5px'}}/> PDF
                    </Button>
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}

      <style>{`
        @keyframes spin { 100% { transform: rotate(360deg); } }
      `}</style>

    </div>
  );
}