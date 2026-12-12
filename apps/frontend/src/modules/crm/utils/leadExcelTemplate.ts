import * as XLSX from "xlsx";

export function downloadLeadExcelTemplate() {
  const today = new Date().toISOString().slice(0, 10);
  const sampleRows = [
    {
      "Buyer Name": "John Smith",
      "Company Name": "Global Home Decor LLC",
      "Contact Number": "+1 555-234-5678",
      "Alternate Number": "+1 555-987-6543",
      "Email": "john@globalhomedecor.com",
      "Alternate Email": "purchasing@globalhomedecor.com",
      "Country": "USA",
      "City": "New York",
      "Website": "https://www.globalhomedecor.com",
      "Address": "350 5th Ave, Suite 4200, New York, NY 10118",
      "Inquiry Date": today,
      "Lead Source": "trade_fair",
      "Lead Category": "export",
      "Product Category": "Wooden Furniture",
      "Priority": "high",
      "Inquiry Details": "Interested in solid mango wood dining tables",
    },
  ];

  const ws = XLSX.utils.json_to_sheet(sampleRows);
  ws["!cols"] = [
    { wch: 20 },
    { wch: 26 },
    { wch: 18 },
    { wch: 18 },
    { wch: 28 },
    { wch: 28 },
    { wch: 14 },
    { wch: 14 },
    { wch: 28 },
    { wch: 36 },
    { wch: 14 },
    { wch: 14 },
    { wch: 16 },
    { wch: 20 },
    { wch: 12 },
    { wch: 34 },
  ];

  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, "Leads Template");
  XLSX.writeFile(wb, "Lead_Upload_Template.xlsx");
}

