// src/components/prestacao-servicos/GerenciadorOS.tsx
import { useState, useEffect } from 'react';
import { collection, onSnapshot, query, where, addDoc, serverTimestamp, doc, updateDoc, deleteDoc } from 'firebase/firestore';
import { db } from '../../services/firebase';
import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";
import logoCarvalho from '../../assets/logopdf.png';

import { FileText, Plus, Trash2, Check, Clock, X, Edit, Eye, Smartphone, Send, Download, Calendar, Filter } from 'lucide-react';
import Button from '../ui/Button';
import Input from '../ui/Input';
import ModalAssinatura from './ModalAssinatura';

interface Props { setorAtivo: string; isPortrait: boolean; avisar: (msg: string, tipo?: 'sucesso'|'erro') => void; }

export default function GerenciadorOS({ setorAtivo, isPortrait, avisar }: Props) {
  const [historicoOS, setHistoricoOS] = useState<any[]>([]);
  const [tipoEscopo, setTipoEscopo] = useState('Peças Avulsas / Componentes');
  const [itensOS, setItensOS] = useState([{ quantidade: 1, descricao: '', serial: '' }]);
  const [descricaoServicoOS, setDescricaoServicoOS] = useState('');
  
  const [osEditando, setOsEditando] = useState<any>(null);
  const [osAberta, setOsAberta] = useState<any>(null);
  const [modalAssinatura, setModalAssinatura] = useState<'fechado' | 'prestador' | 'cliente'>('fechado');
  
  const [pdfPreviewUrl, setPdfPreviewUrl] = useState<string | null>(null);
  const [mesFiltro, setMesFiltro] = useState<string>('todos');

  useEffect(() => {
    if (!setorAtivo) return;

    const q = query(
        collection(db, 'ordens_servico'),
        where('setorId', '==', setorAtivo)
    );

    const unsub = onSnapshot(q, (snap) => {
        const lista = snap.docs.map(doc => ({
            id: doc.id,
            ...doc.data()
        }));

        lista.sort(
            (a: any, b: any) =>
                (b.dataEmissao?.toMillis() || 0) -
                (a.dataEmissao?.toMillis() || 0)
        );

        setHistoricoOS(lista);

        setOsAberta(prev => {
            if (!prev) return null;
            const atualizada = lista.find(os => os.id === prev.id);
            return atualizada || null;
        });
    });

    return () => unsub();
}, [setorAtivo]);

  // Helpers de Formatação de Data e Mês
  const obterDataOS = (os: any): Date | null => {
    if (!os?.dataEmissao) return null;
    if (typeof os.dataEmissao.toDate === 'function') return os.dataEmissao.toDate();
    if (os.dataEmissao.seconds) return new Date(os.dataEmissao.seconds * 1000);
    if (os.dataEmissao instanceof Date) return os.dataEmissao;
    return new Date(os.dataEmissao);
  };

  const formatarDataExibicao = (os: any): string => {
    const d = obterDataOS(os);
    if (!d) return 'Data não informada';
    return d.toLocaleDateString('pt-BR', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    });
  };

  const obterChaveMes = (os: any): string => {
    const d = obterDataOS(os);
    if (!d) return 'sem-data';
    const ano = d.getFullYear();
    const mes = String(d.getMonth() + 1).padStart(2, '0');
    return `${ano}-${mes}`;
  };

  const formatarRotuloMes = (chaveMes: string): string => {
    if (chaveMes === 'sem-data') return 'Sem Data Registrada';
    const [ano, mes] = chaveMes.split('-');
    const data = new Date(Number(ano), Number(mes) - 1, 1);
    const nomeMes = data.toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' });
    return nomeMes.charAt(0).toUpperCase() + nomeMes.slice(1);
  };

  // Contagem e Agrupamento por Mês
  const contagemPorMes = historicoOS.reduce((acc: Record<string, number>, os) => {
    const chave = obterChaveMes(os);
    acc[chave] = (acc[chave] || 0) + 1;
    return acc;
  }, {});

  const listaMeses = Object.keys(contagemPorMes).sort().reverse();

  const historicoFiltrado = historicoOS.filter(os => {
    if (mesFiltro === 'todos') return true;
    return obterChaveMes(os) === mesFiltro;
  });

  const adicionarItemOS = () => setItensOS([...itensOS, { quantidade: 1, descricao: '', serial: '' }]);
  const removerItemOS = (index: number) => setItensOS(itensOS.filter((_, i) => i !== index));
  const atualizarItemOS = (index: number, campo: 'quantidade' | 'descricao' | 'serial', valor: any) => {
    const novos = [...itensOS];
    novos[index] = { ...novos[index], [campo]: valor };
    setItensOS(novos);
  };

  const iniciarEdicaoOS = (os: any) => {
    if (!os) return;
    setOsEditando(os);
    setTipoEscopo(os.tipoEscopo || 'Peças Avulsas / Componentes');
    setItensOS(
        os.itens?.length
            ? os.itens
            : [{ quantidade: 1, descricao: '', serial: '' }]
    );
    setDescricaoServicoOS(os.descricaoServico || '');
    setOsAberta(null);

    setTimeout(() => {
        window.scrollTo({
            top: 0,
            behavior: 'smooth'
        });
    }, 100);
  };

  const cancelarEdicaoOS = () => {
    setOsEditando(null);
    setTipoEscopo('Peças Avulsas / Componentes');
    setItensOS([{ quantidade: 1, descricao: '', serial: '' }]);
    setDescricaoServicoOS('');
  };

  const registrarESalvarOS = async (e: React.FormEvent) => {
    e.preventDefault();

    if (itensOS.length === 0 || itensOS.some(i => !i.descricao.trim())) {
      avisar("Preencha as descrições no carrinho.", "erro");
      return;
    }

    try {
      if (osEditando) {
        await updateDoc(
          doc(db, "ordens_servico", osEditando.id),
          {
            tipoEscopo,
            itens: itensOS,
            descricaoServico: descricaoServicoOS,
          }
        );

        avisar("OS e PDF atualizados com sucesso!");
        setOsAberta(null);
      } else {
        await addDoc(
          collection(db, "ordens_servico"),
          {
            setorId: setorAtivo,
            tipoEscopo,
            itens: itensOS,
            descricaoServico: descricaoServicoOS,
            assinaturaPrestador: "",
            assinaturaCliente: "",
            status: "Aguardando Assinaturas",
            dataEmissao: serverTimestamp(),
          }
        );

        avisar("OS salva no banco!");
      }

      cancelarEdicaoOS();
    } catch (e) {
      console.error(e);
      avisar("Erro ao salvar a OS.", "erro");
    }
  };

  const excluirOS = async (id: string, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    if (!window.confirm("Tem certeza que deseja excluir esta Ordem de Serviço?")) return;

    try {
      await deleteDoc(doc(db, "ordens_servico", id));
      avisar("OS excluída com sucesso!");
      if (osAberta?.id === id) setOsAberta(null);
    } catch (e) {
      console.error(e);
      avisar("Erro ao excluir a OS.", "erro");
    }
  };

  const salvarAssinaturaNaOS = async (base64: string, nomeDigitado: string) => {
    if (!osAberta) return;
    try {
      const atualizacoes: any = {};
      
      if (modalAssinatura === 'prestador') {
        atualizacoes.assinaturaPrestador = base64;
        atualizacoes.nomePrestadorAssinatura = nomeDigitado;
      }
      
      if (modalAssinatura === 'cliente') {
        atualizacoes.assinaturaCliente = base64;
        atualizacoes.nomeClienteAssinatura = nomeDigitado;
      }
      
      const presFinal = modalAssinatura === 'prestador' ? base64 : osAberta.assinaturaPrestador;
      const cliFinal = modalAssinatura === 'cliente' ? base64 : osAberta.assinaturaCliente;
      if (presFinal && cliFinal) atualizacoes.status = 'Concluída';

      await updateDoc(doc(db, 'ordens_servico', osAberta.id), atualizacoes);
      avisar("Assinatura anexada com sucesso!"); 
      setModalAssinatura('fechado');
    } catch(e) { 
      avisar("Erro ao salvar assinatura", "erro"); 
    }
  };

  const construirPDFViaUnica = (osDados: any, tipoVia: 'cliente' | 'interna') => {
    const docPdf = new jsPDF('p', 'mm', 'a4');
    const azulEscuro = [30, 41, 59];
    const dataObj = obterDataOS(osDados) || new Date();
    const dataDoc = dataObj.toLocaleDateString('pt-BR');
    const numeroOS = osDados.id ? osDados.id.slice(-6).toUpperCase() : "NOVA";
    const tituloVia = tipoVia === 'cliente' ? "1ª VIA - CLIENTE" : "2ª VIA - CONTROLE INTERNO";

    try { docPdf.addImage(logoCarvalho, 'PNG', 15, 10, 40, 14); } catch(e){}
    docPdf.setFont("helvetica", "bold"); docPdf.setFontSize(18); docPdf.setTextColor(...azulEscuro);
    docPdf.text("ORDEM DE SERVIÇO", 105, 18, { align: 'center' });
    
    docPdf.setFontSize(10); docPdf.setTextColor(100, 100, 100);
    docPdf.text(tituloVia, 195, 15, { align: 'right' });
    docPdf.text(`OS Nº: ${numeroOS}`, 195, 20, { align: 'right' });
    docPdf.text(`Emissão: ${dataDoc}`, 195, 25, { align: 'right' });
    
    docPdf.setLineWidth(0.5); docPdf.line(15, 29, 195, 29);
    
    docPdf.setFillColor(241, 245, 249); docPdf.rect(15, 33, 80, 26, "F");
    docPdf.setFontSize(9); docPdf.setTextColor(0, 0, 0);
    docPdf.setFont("helvetica", "bold"); docPdf.text("PRESTADOR DO SERVIÇO", 18, 38);
    docPdf.setFont("helvetica", "normal"); 
    docPdf.text("CARVALHO FUNILARIA LTDA", 18, 43);
    docPdf.text("CNPJ: 31.362.302/0001-33", 18, 48);
    docPdf.text("Tel: (16) 99720-2288 | acarloscarvalho71@gmail.com", 18, 53); 
    
    docPdf.setFillColor(241, 245, 249); docPdf.rect(115, 33, 80, 26, "F");
    docPdf.setFont("helvetica", "bold"); docPdf.text("CLIENTE / TOMADOR", 118, 38);
    docPdf.setFont("helvetica", "normal"); 
    const infoCliente = docPdf.splitTextToSize("Hyundai Rotem Brasil Industria e Comercio de Trens Ltda.\nCNPJ: 17.866.875/0004-16", 74);
    docPdf.text(infoCliente, 118, 43);

    docPdf.setFont("helvetica", "bold"); docPdf.setFontSize(11);
    docPdf.text("INFORMAÇÕES DO SERVIÇO", 15, 66);
    docPdf.setFont("helvetica", "normal"); docPdf.setFontSize(10);
    docPdf.text(`Escopo de Atuação: ${osDados.tipoEscopo}`, 15, 72);
    docPdf.text(`Status Atual: ${(osDados.status || 'Pendente').toUpperCase()}`, 195, 72, { align: 'right' });
    
    const renderTable = typeof autoTable === 'function' ? autoTable : (autoTable as any).default;
    renderTable(docPdf, {
      startY: 78,
      head: [["QTD", "DESCRIÇÃO DETALHADA DA PEÇA / SERVIÇO", "SERIAL / IDENTIFICADOR"]],
      body: (osDados.itens || []).map((i: any) => [`${i.quantidade} un`, i.descricao, i.serial || 'S/ Registro']),
      theme: 'grid',
      headStyles: { fillColor: [59, 130, 246], textColor: [255, 255, 255], halign: 'center' },
      columnStyles: { 0: { halign: 'center', cellWidth: 20 }, 2: { halign: 'center', cellWidth: 55 } },
      styles: { fontSize: 9, cellPadding: 5 }
    });

    const finalY = (docPdf as any).lastAutoTable.finalY + 10;
    
    docPdf.setFont("helvetica", "bold"); docPdf.setFontSize(11);
    docPdf.text("OBSERVAÇÕES TÉCNICAS E ATIVIDADES ADICIONAIS", 15, finalY);
    docPdf.setFont("helvetica", "normal"); docPdf.setFontSize(10);
    const textoObs = osDados.descricaoServico || 'Serviços executados rigorosamente conforme as peças e quantidades detalhadas acima, respeitando os padrões de qualidade acordados.';
    const splitDesc = docPdf.splitTextToSize(textoObs, 180);
    docPdf.text(splitDesc, 15, finalY + 7);

    const termoY = finalY + 18 + (splitDesc.length * 5);
    docPdf.setFontSize(8); docPdf.setTextColor(100, 100, 100);
    const termoText = "A assinatura deste documento confirma a execução, conferência e aceite dos serviços acima descritos nas quantidades indicadas. O cliente atesta que as peças foram recebidas e inspecionadas em conformidade com o escopo acordado entre as partes.";
    const termo = docPdf.splitTextToSize(termoText, 180);
    docPdf.text(termo, 15, termoY);

    const yAssinatura = Math.max(termoY + 30, 235);
    docPdf.setDrawColor(0,0,0); docPdf.setLineWidth(0.5); docPdf.setTextColor(0, 0, 0);

    // BLOCO DE ASSINATURA: PRESTADOR
    if (osDados.assinaturaPrestador) { try { docPdf.addImage(osDados.assinaturaPrestador, 'JPEG', 30, yAssinatura - 25, 40, 20); } catch(e){} }
    docPdf.line(20, yAssinatura, 80, yAssinatura);
    docPdf.setFontSize(10); docPdf.setFont("helvetica", "bold");
    docPdf.text("Carvalho Funilaria e Pinturas", 50, yAssinatura + 5, { align: 'center' });
    docPdf.setFont("helvetica", "normal"); 
    docPdf.text("Prestador do Serviço", 50, yAssinatura + 10, { align: 'center' });
    if (osDados.nomePrestadorAssinatura) {
      docPdf.setFontSize(8);
      docPdf.text(`Assinado por: ${osDados.nomePrestadorAssinatura}`, 50, yAssinatura + 15, { align: 'center' });
    }

    // BLOCO DE ASSINATURA: CLIENTE
    if (osDados.assinaturaCliente) { try { docPdf.addImage(osDados.assinaturaCliente, 'JPEG', 130, yAssinatura - 25, 40, 20); } catch(e){} }
    docPdf.line(120, yAssinatura, 180, yAssinatura);
    docPdf.setFontSize(10); docPdf.setFont("helvetica", "bold");
    docPdf.text("Hyundai Rotem Brasil", 150, yAssinatura + 5, { align: 'center' });
    docPdf.setFont("helvetica", "normal"); 
    docPdf.text("De Acordo / Recebedor", 150, yAssinatura + 10, { align: 'center' });
    if (osDados.nomeClienteAssinatura) {
      docPdf.setFontSize(8);
      docPdf.text(`Assinado por: ${osDados.nomeClienteAssinatura}`, 150, yAssinatura + 15, { align: 'center' });
    }

    return docPdf;
  };

  const gerarEBaixarPDF = (tipoVia: 'cliente' | 'interna') => {
    if (!osAberta) return;
    const docPdf = construirPDFViaUnica(osAberta, tipoVia);
    const numeroOS = osAberta.id.slice(-6).toUpperCase();
    docPdf.save(`OS_Carvalho_${numeroOS}_VIA_${tipoVia.toUpperCase()}.pdf`);
  };

  const visualizarPDF = () => {
    if (!osAberta) return;
    const docPdf = construirPDFViaUnica(osAberta, 'cliente'); 
    const blobUrl = docPdf.output('bloburl');
    setPdfPreviewUrl(blobUrl.toString());
  };

  const enviarLinkWhatsApp = () => {
    if (!osAberta) return;
    const urlAssinatura = `${window.location.origin}/assinar-os/${osAberta.id}`;
    const texto = `Olá! A Carvalho Funilaria preparou a Ordem de Serviço (OS Nº ${osAberta.id.slice(-6).toUpperCase()}) referente aos serviços prestados.\n\nPor favor, confira os dados no link abaixo e realize a sua assinatura digital para concluirmos o processo:\n\n🔗 *Acessar e Assinar OS:*\n${urlAssinatura}\n\nObrigado!`;
    window.open(`https://wa.me/?text=${encodeURIComponent(texto)}`, '_blank');
  };

  return (
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '20px' }}>
      
      {/* Coluna 1: Formulário de Criação/Edição */}
      <div style={{ backgroundColor: 'white', padding: '20px', borderRadius: '16px', borderTop: osEditando ? '4px solid #3b82f6' : '4px solid #8b5cf6', height: 'fit-content' }}>
        <h3 style={{ fontSize: '16px', margin: '0 0 20px 0', display: 'flex', alignItems: 'center', gap: '8px' }}>
          <FileText size={18} color="#8b5cf6" /> {osEditando ? `Editando OS (${osEditando.id.slice(-6).toUpperCase()})` : 'Elaborar Nova OS'}
        </h3>
        <form key={osEditando?.id || "nova"} onSubmit={registrarESalvarOS} style={{ display: 'flex', flexDirection: 'column', gap: '15px' }}>
          <select value={tipoEscopo} onChange={e => setTipoEscopo(e.target.value)} style={{ width: '100%', padding: '12px', borderRadius: '8px', border: '1px solid #cbd5e1' }}>
            <option>Trem Inteiro</option>
            <option>Carro Específico</option>
            <option>Peças Avulsas / Componentes</option>
          </select>

          <div style={{ borderTop: '2px dashed #e2e8f0', paddingTop: '15px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '10px' }}>
              <strong>Lista de Peças</strong>
              <Button type="button" onClick={adicionarItemOS} style={{ padding: '6px 12px', fontSize: '12px' }}><Plus size={14}/> Add Linha</Button>
            </div>
            {itensOS.map((item, index) => (
              <div key={index} style={{ display: 'flex', flexDirection: 'column', gap: '10px', marginBottom: '15px', paddingBottom: '15px', borderBottom: '1px dashed #cbd5e1' }}>
                <div style={{ display: 'flex', gap: '10px' }}>
                  <Input type="number" value={item.quantidade} onChange={e => atualizarItemOS(index, 'quantidade', Number(e.target.value))} placeholder="Qtd" required />
                  <Input value={item.descricao} onChange={e => atualizarItemOS(index, 'descricao', e.target.value)} placeholder="Descrição" required />
                  <button type="button" onClick={() => removerItemOS(index)} disabled={itensOS.length === 1} style={{ border: 'none', background: 'none', color: itensOS.length === 1 ? '#cbd5e1' : '#ef4444', cursor: 'pointer' }}><Trash2 size={18}/></button>
                </div>
                <Input value={item.serial} onChange={e => atualizarItemOS(index, 'serial', e.target.value)} placeholder="Serial (Opcional)" />
              </div>
            ))}
          </div>

          <textarea rows={3} value={descricaoServicoOS} onChange={e => setDescricaoServicoOS(e.target.value)} placeholder="Observações..." style={{ padding: '12px', borderRadius: '8px', border: '1px solid #cbd5e1' }} />
          
          <div style={{ display: 'flex', gap: '10px' }}>
            {osEditando && <Button type="button" onClick={cancelarEdicaoOS} style={{ flex: 1, backgroundColor: '#e2e8f0', color: '#475569' }}>Cancelar</Button>}
            <Button type="submit" style={{ flex: 2, backgroundColor: osEditando ? '#3b82f6' : '#8b5cf6' }}>
              {osEditando ? 'Atualizar OS & PDF' : 'Salvar OS'}
            </Button>
          </div>
        </form>
      </div>

      {/* Coluna 2: Histórico, Filtro por Mês e Exclusão */}
      <div style={{ backgroundColor: 'white', padding: '20px', borderRadius: '16px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '15px' }}>
          <h3 style={{ fontSize: '16px', margin: 0, display: 'flex', alignItems: 'center', gap: '8px' }}>
            <FileText size={18} color="#3b82f6" /> Histórico de OS ({historicoFiltrado.length})
          </h3>
        </div>

        {/* Filtro por Mês */}
        <div style={{ backgroundColor: '#f8fafc', padding: '12px', borderRadius: '10px', border: '1px solid #e2e8f0', marginBottom: '15px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px', marginBottom: '8px', fontSize: '13px', fontWeight: 'bold', color: '#475569' }}>
            <Filter size={15} color="#64748b" /> Filtrar por Mês de Criação:
          </div>
          <select
            value={mesFiltro}
            onChange={e => setMesFiltro(e.target.value)}
            style={{ width: '100%', padding: '8px 12px', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '13px', backgroundColor: 'white' }}
          >
            <option value="todos">Todos os Meses (Total: {historicoOS.length} OSs)</option>
            {listaMeses.map(mesKey => (
              <option key={mesKey} value={mesKey}>
                {formatarRotuloMes(mesKey)} ({contagemPorMes[mesKey]} {contagemPorMes[mesKey] === 1 ? 'OS' : 'OSs'})
              </option>
            ))}
          </select>
        </div>

        {/* Mensagem do Filtro Ativo */}
        {mesFiltro !== 'todos' && (
          <div style={{ marginBottom: '15px', padding: '8px 12px', backgroundColor: '#eff6ff', borderRadius: '8px', border: '1px solid #bfdbfe', fontSize: '12px', color: '#1e40af', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span>Mostrando OSs de <strong>{formatarRotuloMes(mesFiltro)}</strong></span>
            <span style={{ backgroundColor: '#3b82f6', color: 'white', padding: '2px 8px', borderRadius: '12px', fontWeight: 'bold' }}>
              {contagemPorMes[mesFiltro] || 0}
            </span>
          </div>
        )}

        {/* Lista de OSs */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', maxHeight: '600px', overflowY: 'auto' }}>
          {historicoFiltrado.length === 0 ? (
            <p style={{ textAlign: 'center', color: '#94a3b8', fontSize: '13px', padding: '20px 0' }}>
              Nenhuma Ordem de Serviço encontrada para este filtro.
            </p>
          ) : (
            historicoFiltrado.map(os => (
              <div key={os.id} onClick={() => setOsAberta(os)} style={{ backgroundColor: os.status === 'Concluída' ? '#f0fdf4' : '#fffbeb', padding: '14px', borderRadius: '12px', cursor: 'pointer', border: '1px solid', borderColor: os.status === 'Concluída' ? '#bbf7d0' : '#fef08a' }}>
                
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                  <div>
                    <strong style={{ fontSize: '14px', color: '#1e293b' }}>OS Nº {os.id.slice(-6).toUpperCase()}</strong>
                    {/* Exibição da Data */}
                    <div style={{ fontSize: '11px', color: '#64748b', display: 'flex', alignItems: 'center', gap: '4px', marginTop: '3px' }}>
                      <Calendar size={12} color="#64748b" /> {formatarDataExibicao(os)}
                    </div>
                  </div>
                  
                  <span style={{ fontSize: '10px', backgroundColor: os.status === 'Concluída' ? '#dcfce7' : '#fef08a', color: os.status === 'Concluída' ? '#166534' : '#854d0e', padding: '4px 8px', borderRadius: '50px', display: 'flex', alignItems: 'center', gap: '4px', fontWeight: 'bold' }}>
                     {os.status === 'Concluída' ? <Check size={12}/> : <Clock size={12}/>} {os.status}
                  </span>
                </div>

                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '10px', paddingTop: '8px', borderTop: '1px dashed #cbd5e1' }}>
                  <span style={{ fontSize: '12px', color: '#475569' }}>
                    {os.itens?.length || 0} {os.itens?.length === 1 ? 'item' : 'itens'} • {os.tipoEscopo}
                  </span>
                  
                  {/* Botões rápidos de Editar e Excluir */}
                  <div style={{ display: 'flex', gap: '6px' }} onClick={e => e.stopPropagation()}>
                    <button
                      onClick={() => iniciarEdicaoOS(os)}
                      style={{ border: 'none', background: '#e0e7ff', color: '#3730a3', padding: '6px', borderRadius: '6px', cursor: 'pointer' }}
                      title="Editar OS e Dados do PDF"
                    >
                      <Edit size={14}/>
                    </button>
                    <button
                      onClick={(e) => excluirOS(os.id, e)}
                      style={{ border: 'none', background: '#fee2e2', color: '#991b1b', padding: '6px', borderRadius: '6px', cursor: 'pointer' }}
                      title="Excluir OS"
                    >
                      <Trash2 size={14}/>
                    </button>
                  </div>
                </div>

              </div>
            ))
          )}
        </div>
      </div>

      {/* MODAL DE DETALHES DA OS */}
      {osAberta && (
        <div style={{ position: 'fixed', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(15, 23, 42, 0.9)', zIndex: 15000, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '15px' }}>
          <div style={{ backgroundColor: 'white', width: '100%', maxWidth: '600px', borderRadius: '24px', padding: '25px', maxHeight: '95vh', overflowY: 'auto' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '15px' }}>
              <div>
                <h2 style={{ margin: 0 }}>OS Nº {osAberta.id.slice(-6).toUpperCase()}</h2>
                {/* Data no Modal */}
                <span style={{ fontSize: '12px', color: '#64748b', display: 'flex', alignItems: 'center', gap: '4px', marginTop: '4px' }}>
                  <Calendar size={14} color="#64748b"/> Emissão: {formatarDataExibicao(osAberta)}
                </span>
              </div>
              
              <div style={{ display: 'flex', gap: '8px' }}>
                <button onClick={visualizarPDF} style={{ background: '#f1f5f9', color: '#475569', border: 'none', padding: '8px', borderRadius: '8px', cursor: 'pointer' }} title="Pré-visualizar Documento"><Eye size={20}/></button>
                <button onClick={() => iniciarEdicaoOS(osAberta)} style={{ background: '#e0e7ff', color: '#3730a3', border: 'none', padding: '8px', borderRadius: '8px', cursor: 'pointer' }} title="Editar OS"><Edit size={20}/></button>
                <button onClick={(e) => excluirOS(osAberta.id, e)} style={{ background: '#fee2e2', color: '#991b1b', border: 'none', padding: '8px', borderRadius: '8px', cursor: 'pointer' }} title="Excluir OS"><Trash2 size={20}/></button>
                <button onClick={() => setOsAberta(null)} style={{ background: '#f1f5f9', border: 'none', padding: '8px', borderRadius: '8px', cursor: 'pointer' }}><X size={20}/></button>
              </div>
            </div>
            
            <div style={{ backgroundColor: '#f5f3ff', padding: '15px', borderRadius: '12px', border: '1px solid #ddd6fe', marginBottom: '20px', display: 'flex', flexDirection: 'column', gap: '10px' }}>
               <h4 style={{ margin: 0, fontSize: '14px', color: '#4c1d95', display: 'flex', alignItems: 'center', gap: '6px' }}>
                 <Smartphone size={16} /> Enviar para Assinatura Externa
               </h4>
               <p style={{ margin: 0, fontSize: '12px', color: '#6d28d9' }}>Envie um link único para o cliente analisar e assinar no próprio celular.</p>
               <Button onClick={enviarLinkWhatsApp} disabled={osAberta.status === 'Concluída'} style={{ backgroundColor: '#10b981', display: 'flex', justifyContent: 'center', gap: '8px' }}>
                 <Send size={16}/> Enviar Link via WhatsApp
               </Button>
            </div>

            <div style={{ borderTop: '2px dashed #e2e8f0', paddingTop: '15px', marginBottom: '20px' }}>
              <h4 style={{ fontSize: '14px', color: '#1e293b', marginBottom: '10px' }}>Assinatura Presencial</h4>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                
                <Button 
                  onClick={() => setModalAssinatura('prestador')} 
                  disabled={!!osAberta.assinaturaPrestador}
                  style={{ backgroundColor: osAberta.assinaturaPrestador ? '#10b981' : '#3b82f6', opacity: osAberta.assinaturaPrestador ? 0.7 : 1 }}
                >
                  {osAberta.assinaturaPrestador ? '✅ Carvalho Assinou' : 'Assinar (Carvalho)'}
                </Button>
                
                <Button 
                  onClick={() => setModalAssinatura('cliente')} 
                  disabled={!!osAberta.assinaturaCliente}
                  style={{ backgroundColor: osAberta.assinaturaCliente ? '#10b981' : '#8b5cf6', opacity: osAberta.assinaturaCliente ? 0.7 : 1 }}
                >
                  {osAberta.assinaturaCliente ? '✅ Hyundai Assinou' : 'Assinar (Hyundai)'}
                </Button>

              </div>
            </div>

            <div style={{ borderTop: '2px solid #f1f5f9', paddingTop: '15px' }}>
              <h4 style={{ fontSize: '14px', color: '#1e293b', marginBottom: '10px' }}>Baixar Vias do Documento Final</h4>
              <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
                <Button onClick={() => gerarEBaixarPDF('cliente')} style={{ flex: 1, backgroundColor: '#1e293b', display: 'flex', justifyContent: 'center', gap: '6px' }}>
                  <Download size={16}/> Via Cliente
                </Button>
                <Button onClick={() => gerarEBaixarPDF('interna')} style={{ flex: 1, backgroundColor: '#475569', display: 'flex', justifyContent: 'center', gap: '6px' }}>
                  <Download size={16}/> Via Interna
                </Button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* MODAL DE PRÉ-VISUALIZAÇÃO DO PDF */}
      {pdfPreviewUrl && (
        <div style={{ position: 'fixed', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(15, 23, 42, 0.95)', zIndex: 16000, display: 'flex', flexDirection: 'column', backdropFilter: 'blur(4px)' }}>
          <div style={{ padding: '15px 25px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', backgroundColor: '#1e293b', borderBottom: '1px solid #334155' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px', color: 'white' }}>
              <FileText size={20} color="#3b82f6" />
              <h3 style={{ margin: 0, fontSize: '16px', fontWeight: '500' }}>Pré-visualização da Ordem de Serviço</h3>
            </div>
            <button onClick={() => setPdfPreviewUrl(null)} style={{ background: '#334155', color: 'white', border: 'none', padding: '8px 15px', borderRadius: '8px', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '8px', fontWeight: 'bold' }}>
              <X size={18}/> Fechar Pré-visualização
            </button>
          </div>
          <div style={{ flex: 1, padding: '20px', display: 'flex', justifyContent: 'center', overflow: 'hidden' }}>
            <iframe src={`${pdfPreviewUrl}#toolbar=0`} style={{ width: '100%', maxWidth: '850px', height: '100%', border: 'none', borderRadius: '12px', backgroundColor: 'white', boxShadow: '0 25px 50px -12px rgba(0,0,0,0.5)' }} title="Preview PDF" />
          </div>
        </div>
      )}

      <ModalAssinatura 
        aberto={modalAssinatura !== 'fechado'} 
        titulo={modalAssinatura === 'prestador' ? 'Assinatura Prestador' : 'Assinatura Cliente'}
        isPortrait={isPortrait} 
        onClose={() => setModalAssinatura('fechado')} 
        onSave={salvarAssinaturaNaOS} 
      />
    </div>
  );
}