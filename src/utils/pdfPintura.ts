// src/utils/pdfPintura.ts
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import logoCarvalho from '../assets/logopdf.png';
import { DADOS_EMPRESA } from '../config/empresa';

export const gerarPdfRelatorioPintura = (truque: any, dadosRelatorio?: any) => {
  // Aceita tanto os dados passados na hora do salvamento quanto os salvos no objeto do truque
  const relatorio = dadosRelatorio || truque?.relatorioPintura;

  if (!relatorio) {
    alert('Este truque ainda não possui um relatório de pintura registado.');
    return;
  }

  const doc = new jsPDF('p', 'mm', 'a4');
  const azulCorporativo: [number, number, number] = [30, 41, 59];
  const cinzaClaro: [number, number, number] = [248, 250, 252];

  // Formatação da Data
  let dataFormatada = new Date().toLocaleDateString('pt-BR');
  if (relatorio.dataPreenchimentoTexto) {
    dataFormatada = relatorio.dataPreenchimentoTexto;
  } else if (truque?.dataPintura?.toDate) {
    dataFormatada = truque.dataPintura.toDate().toLocaleDateString('pt-BR');
  }

  // ==========================================
  // 1. CABEÇALHO CORPORATIVO
  // ==========================================
  try {
    doc.addImage(logoCarvalho, 'PNG', 15, 10, 35, 10);
  } catch (e) {
    /* Ignora se o logótipo não carregar */
  }

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.setTextColor(...azulCorporativo);
  doc.text(DADOS_EMPRESA.razaoSocial, 105, 14, { align: 'center' });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(100);
  doc.text(`CNPJ: ${DADOS_EMPRESA.cnpj}`, 105, 19, { align: 'center' });
  doc.text(`${DADOS_EMPRESA.endereco} | ${DADOS_EMPRESA.cidadeEstado}`, 105, 23, { align: 'center' });

  doc.setLineWidth(0.5);
  doc.setDrawColor(...azulCorporativo);
  doc.line(15, 27, 195, 27);

  // ==========================================
  // 2. TÍTULO E IDENTIFICAÇÃO DA PEÇA
  // ==========================================
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14);
  doc.setTextColor(...azulCorporativo);
  doc.text('FICHA DE INSPEÇÃO E CONTROLE DE PINTURA', 105, 35, { align: 'center' });

  doc.setFillColor(...cinzaClaro);
  doc.setDrawColor(203, 213, 225);
  doc.rect(15, 40, 180, 14, 'FD');

  doc.setFontSize(9.5);
  doc.setTextColor(0, 0, 0);
  doc.setFont('helvetica', 'bold');
  doc.text('IDENTIFICAÇÃO DO TRUQUE:', 18, 46);
  doc.setFont('helvetica', 'normal');
  doc.text(truque.identificacao || 'N/A', 68, 46);

  doc.setFont('helvetica', 'bold');
  doc.text('DATA DA INSPEÇÃO:', 130, 46);
  doc.setFont('helvetica', 'normal');
  doc.text(dataFormatada, 168, 46);

  doc.setFont('helvetica', 'bold');
  doc.text('HORÁRIO DE EXECUÇÃO:', 18, 51);
  doc.setFont('helvetica', 'normal');
  const horarioTexto =
    relatorio.processo?.horaInicio && relatorio.processo?.horaFim
      ? `${relatorio.processo.horaInicio} às ${relatorio.processo.horaFim}`
      : 'Não informado';
  doc.text(horarioTexto, 63, 51);

  const renderTable = typeof autoTable === 'function' ? autoTable : (autoTable as any).default;

  // ==========================================
  // 3. TABELA 1: PROCESSO, PREPARAÇÃO E LOTES
  // ==========================================
  renderTable(doc, {
    startY: 59,
    head: [['1. DADOS DO PROCESSO E PRODUTO', 'ESPECIFICAÇÃO']],
    body: [
      ['Substrato (Material)', relatorio.processo?.substrato || '-'],
      ['Preparação da Superfície', relatorio.processo?.preparacao || '-'],
      ['Método de Aplicação', relatorio.processo?.formaAplicacao || '-'],
      ['Lote Componente A (Tinta/Base)', relatorio.produto?.loteA || 'Não informado'],
      ['Lote Componente B (Catalisador)', relatorio.produto?.loteB || 'Não informado'],
      ['Percentual de Diluição', relatorio.produto?.diluicao || '-'],
    ],
    theme: 'grid',
    headStyles: { fillColor: azulCorporativo, textColor: 255, fontSize: 9 },
    styles: { fontSize: 8.5, cellPadding: 2.5 },
    columnStyles: { 0: { fontStyle: 'bold', cellWidth: 75, fillColor: cinzaClaro } },
  });

  // ==========================================
  // 4. TABELA 2: CONDIÇÕES CLIMÁTICAS
  // ==========================================
  const diffNum = parseFloat(relatorio.clima?.diferencaTsTd);
  const aprovadoClima = !isNaN(diffNum) && diffNum >= 3;
  const textoStatusClima = isNaN(diffNum)
    ? 'Não avaliado'
    : aprovadoClima
    ? `${relatorio.clima.diferencaTsTd} °C (APROVADO - Mín. 3,0°C)`
    : `${relatorio.clima.diferencaTsTd} °C (ALERTA - Risco de Condensação)`;

  renderTable(doc, {
    startY: (doc as any).lastAutoTable.finalY + 6,
    head: [['2. CONDIÇÕES CLIMÁTICAS (TERMO-HIGRÔMETRO)', 'MEDIÇÃO REGISTRADA']],
    body: [
      ['URA - Umidade Relativa do Ar (%)', relatorio.clima?.ura ? `${relatorio.clima.ura} %` : '-'],
      ['Ta - Temperatura Ambiente (°C)', relatorio.clima?.ta ? `${relatorio.clima.ta} °C` : '-'],
      ['Ts - Temperatura do Substrato / Peça (°C)', relatorio.clima?.ts ? `${relatorio.clima.ts} °C` : '-'],
      ['Td - Temperatura do Ponto de Orvalho (°C)', relatorio.clima?.td ? `${relatorio.clima.td} °C` : '-'],
      ['Diferença Térmica (Ts - Td)', textoStatusClima],
    ],
    theme: 'grid',
    headStyles: { fillColor: [22, 101, 52], textColor: 255, fontSize: 9 },
    styles: { fontSize: 8.5, cellPadding: 2.5 },
    columnStyles: { 0: { fontStyle: 'bold', cellWidth: 95, fillColor: cinzaClaro } },
    didParseCell: (data: any) => {
      if (data.section === 'body' && data.row.index === 4 && data.column.index === 1 && !isNaN(diffNum)) {
        data.cell.styles.fontStyle = 'bold';
        data.cell.styles.textColor = aprovadoClima ? [22, 163, 74] : [220, 38, 38];
      }
    },
  });

  // ==========================================
  // 5. TABELA 3: MEDIÇÕES DE CAMADA E PERFIL
  // ==========================================
  renderTable(doc, {
    startY: (doc as any).lastAutoTable.finalY + 6,
    head: [['3. MEDIÇÕES DE PERFIL E ESPESSURA DE CAMADA', 'VALOR MEDIDO (µm)']],
    body: [
      ['Perfil de Rugosidade (Após Jateamento)', relatorio.medicoes?.rugosidade ? `${relatorio.medicoes.rugosidade} µm` : '-'],
      ['EPU 1 - Espessura de Película Úmida (1ª Leitura)', relatorio.medicoes?.epu1 ? `${relatorio.medicoes.epu1} µm` : '-'],
      ['EPU 2 - Espessura de Película Úmida (2ª Leitura)', relatorio.medicoes?.epu2 ? `${relatorio.medicoes.epu2} µm` : '-'],
      ['EPS Final - Espessura de Película Seca (Aprovada)', relatorio.medicoes?.eps ? `${relatorio.medicoes.eps} µm` : '-'],
    ],
    theme: 'grid',
    headStyles: { fillColor: [30, 64, 175], textColor: 255, fontSize: 9 },
    styles: { fontSize: 8.5, cellPadding: 2.5 },
    columnStyles: {
      0: { fontStyle: 'bold', cellWidth: 95, fillColor: cinzaClaro },
      1: { fontStyle: 'bold' },
    },
  });

  // ==========================================
  // 6. OBSERVAÇÕES E ASSINATURAS
  // ==========================================
  const obsY = (doc as any).lastAutoTable.finalY + 7;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(...azulCorporativo);
  doc.text('4. OBSERVAÇÕES VISUAIS E DE SECAGEM:', 15, obsY);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(50);
  const textoObs = relatorio.observacoes || 'Acabamento visual uniforme, sem escorrimentos, falhas de cobertura ou bolhas. Peça liberada para estoque/galpão.';
  const linhasObs = doc.splitTextToSize(textoObs, 180);
  doc.text(linhasObs, 15, obsY + 5);

  // Linhas de Assinatura no Rodapé
  const yAssinatura = 268;
  doc.setDrawColor(100);
  doc.setLineWidth(0.4);
  doc.line(25, yAssinatura, 90, yAssinatura);
  doc.line(120, yAssinatura, 185, yAssinatura);

  doc.setFontSize(8.5);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(0);
  doc.text('Inspetor / Pintor Responsável', 57.5, yAssinatura + 4, { align: 'center' });
  doc.text('Controle de Qualidade / Liderança', 152.5, yAssinatura + 4, { align: 'center' });

  doc.setFontSize(7);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(120);
  doc.text(`Documento gerado pelo Sistema de Gestão em ${new Date().toLocaleString('pt-BR')}`, 105, 287, { align: 'center' });

  // Salva o ficheiro PDF
  doc.save(`Ficha_Pintura_${truque.identificacao || 'Truque'}.pdf`);
};