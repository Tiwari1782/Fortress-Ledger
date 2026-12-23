import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import toast from 'react-hot-toast';

export function exportStatementPDF({ statement, balanceData, statementMonth, statementYear }) {
    if (!statement || statement.length === 0) {
        toast.error('No statement data to export');
        return;
    }
    const doc = new jsPDF();

    doc.setFontSize(20);
    doc.setFont('helvetica', 'bold');
    doc.text('FortressLedger', 14, 22);
    doc.setFontSize(10);
    doc.setFont('helvetica', 'normal');
    doc.text('Monthly Account Statement', 14, 30);
    doc.text(`Account: ${balanceData?.account_no || 'N/A'}`, 14, 36);
    doc.text(`Period: ${String(statementMonth).padStart(2, '0')}/${statementYear}`, 14, 42);
    doc.text(`Generated: ${new Date().toLocaleDateString()}`, 14, 48);

    doc.setDrawColor(5, 150, 105);
    doc.line(14, 52, 196, 52);

    autoTable(doc, {
        startY: 58,
        head: [['Date', 'Description', 'Running Balance']],
        body: statement.map(row => [
            row.tx_date ? new Date(row.tx_date).toLocaleDateString() : '-',
            row.description,
            `$${parseFloat(row.running_balance).toFixed(2)}`
        ]),
        styles: { fontSize: 9, cellPadding: 4 },
        headStyles: { fillColor: [5, 150, 105], textColor: 255, fontStyle: 'bold' },
        alternateRowStyles: { fillColor: [245, 250, 248] },
        theme: 'grid'
    });

    doc.save(`FortressLedger_Statement_${statementYear}_${String(statementMonth).padStart(2, '0')}.pdf`);
    toast.success('PDF statement exported successfully');
}
