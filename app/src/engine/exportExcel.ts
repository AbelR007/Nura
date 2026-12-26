import ExcelJS from 'exceljs';
import { getDaysInMonth, getMonthLabel, isSunday } from '../data/seedPicu';
import { MonthRoster, SHIFT_META, TIER_LABELS, TIER_ORDER } from '../types/roster';
import { computeDailyCounts } from './validator';

export async function exportRosterToExcel(roster: MonthRoster): Promise<void> {
  const days = getDaysInMonth(roster.year, roster.month);
  const workbook = new ExcelJS.Workbook();
  const safeSheetName =
    `${roster.unit || 'Ward'} ${getMonthLabel(roster.year, roster.month)}`
      .replace(/[\\/?*[\]:]/g, ' ')
      .trim()
      .slice(0, 31) || 'Duty Roster';

  const sheet = workbook.addWorksheet(safeSheetName, {
    pageSetup: { orientation: 'landscape', paperSize: 9, fitToPage: true, fitToWidth: 1, fitToHeight: 0 },
  });

  const totalCols = 3 + days + 1; // Sl, Name, GL ID, 1..days, Remarks

  // Row 1-2: Organization Header
  sheet.mergeCells(1, 1, 1, 10);
  const hospCell = sheet.getCell(1, 1);
  hospCell.value =
    [roster.hospitalName, roster.hospitalSubtitle].filter(Boolean).join(' ') || 'NURSES DUTY ROSTER';
  hospCell.font = { bold: true, size: 14 };

  sheet.mergeCells(1, 11, 2, totalCols - 8);
  const titleCell = sheet.getCell(1, 11);
  titleCell.value = 'NURSES DUTY ROSTER';
  titleCell.font = { bold: true, size: 16 };
  titleCell.alignment = { horizontal: 'center', vertical: 'middle' };

  sheet.mergeCells(1, totalCols - 7, 1, totalCols);
  const monthCell = sheet.getCell(1, totalCols - 7);
  monthCell.value = `MONTH: ${getMonthLabel(roster.year, roster.month)}`;
  monthCell.font = { bold: true, size: 11 };

  sheet.mergeCells(2, 1, 2, 10);
  sheet.getCell(2, 1).value = [roster.hospitalAddress, roster.accreditation].filter(Boolean).join(' | ');
  sheet.getCell(2, 1).font = { size: 9, italic: true };

  sheet.mergeCells(2, totalCols - 7, 2, totalCols);
  const unitCell = sheet.getCell(2, totalCols - 7);
  unitCell.value = `UNIT: ${roster.unit || 'Ward'}`;
  unitCell.font = { bold: true, size: 11 };

  // Row 4: Table Header
  const headerRowIdx = 4;
  const headerValues: (string | number)[] = ['Sl. No.', 'Name', 'GL Nurses ID'];
  for (let d = 1; d <= days; d++) headerValues.push(d);
  headerValues.push('Remarks');

  const headerRow = sheet.getRow(headerRowIdx);
  headerRow.values = headerValues;
  headerRow.font = { bold: true, size: 10 };
  headerRow.alignment = { horizontal: 'center', vertical: 'middle' };
  headerRow.height = 22;

  for (let c = 1; c <= totalCols; c++) {
    const cell = headerRow.getCell(c);
    cell.border = {
      top: { style: 'thin' },
      left: { style: 'thin' },
      bottom: { style: 'thin' },
      right: { style: 'thin' },
    };
    const dayNum = c - 3;
    if (dayNum >= 1 && dayNum <= days && (isSunday(roster.year, roster.month, dayNum) || roster.publicHolidays.includes(dayNum))) {
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFEE2E2' } };
      cell.font = { bold: true, size: 10, color: { argb: 'FFB91C1C' } };
    } else {
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFE2E8F0' } };
    }
  }

  let rowIdx = 5;

  // Grouped by Experience Tier
  for (const tier of TIER_ORDER) {
    const tierNurses = roster.nurses.filter((n) => n.tier === tier);
    if (tierNurses.length === 0) continue;

    // Tier Divider Row
    sheet.mergeCells(rowIdx, 1, rowIdx, totalCols);
    const tierCell = sheet.getCell(rowIdx, 1);
    tierCell.value = TIER_LABELS[tier];
    tierCell.font = { bold: true, size: 10, color: { argb: 'FF991B1B' } };
    for (let c = 1; c <= totalCols; c++) {
      const mc = sheet.getCell(rowIdx, c);
      mc.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFEF2F2' } };
      mc.border = {
        top: { style: 'thin' },
        left: { style: 'thin' },
        bottom: { style: 'thin' },
        right: { style: 'thin' },
      };
    }
    rowIdx++;

    for (const nurse of tierNurses) {
      const row = sheet.getRow(rowIdx);
      const vals: (string | number)[] = [nurse.slNo, nurse.name, nurse.glId];
      for (let d = 1; d <= days; d++) {
        vals.push(roster.cells[nurse.id]?.[d] ?? '');
      }
      vals.push(roster.remarks[nurse.id] || (nurse.active ? '' : 'Resigned'));
      row.values = vals;
      row.height = 18;

      for (let c = 1; c <= totalCols; c++) {
        const cell = row.getCell(c);
        cell.border = {
          top: { style: 'thin' },
          left: { style: 'thin' },
          bottom: { style: 'thin' },
          right: { style: 'thin' },
        };
        if (c === 2 || c === totalCols) {
          cell.alignment = { horizontal: 'left', vertical: 'middle' };
          cell.font = { size: 9, bold: c === 2 };
        } else {
          cell.alignment = { horizontal: 'center', vertical: 'middle' };
          cell.font = { size: 9 };
        }

        const dayNum = c - 3;
        if (dayNum >= 1 && dayNum <= days) {
          const code = roster.cells[nurse.id]?.[dayNum] ?? '';
          if (code && SHIFT_META[code]) {
            const hex = SHIFT_META[code].badgeBg.replace('#', 'FF');
            cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: hex } };
            cell.font = { size: 9, bold: true, color: { argb: SHIFT_META[code].badgeText.replace('#', 'FF') } };
          }
        }
      }
      rowIdx++;
    }
  }

  // Daily Summary Rows: Morning, Evening, Night, Off, Leave
  const dailyCounts = computeDailyCounts(roster);
  const summaryRows: Array<{ label: string; key: 'M' | 'E' | 'N' | 'O' | 'Leave' }> = [
    { label: 'Morning', key: 'M' },
    { label: 'Evening', key: 'E' },
    { label: 'Night', key: 'N' },
    { label: 'Off', key: 'O' },
    { label: 'Leave', key: 'Leave' },
  ];

  const summaryStart = rowIdx;
  for (let i = 0; i < summaryRows.length; i++) {
    const sr = summaryRows[i];
    const row = sheet.getRow(rowIdx);
    row.getCell(3).value = sr.label;
    row.getCell(3).font = { bold: true, size: 9 };
    for (let d = 1; d <= days; d++) {
      const cell = row.getCell(3 + d);
      cell.value = dailyCounts[d - 1][sr.key];
      cell.alignment = { horizontal: 'center', vertical: 'middle' };
      cell.font = { bold: true, size: 9 };
    }
    for (let c = 1; c <= totalCols; c++) {
      row.getCell(c).border = {
        top: { style: 'thin' },
        left: { style: 'thin' },
        bottom: { style: 'thin' },
        right: { style: 'thin' },
      };
    }
    rowIdx++;
  }
  sheet.mergeCells(summaryStart, 1, summaryStart + summaryRows.length - 1, 2);
  const noOfStaffCell = sheet.getCell(summaryStart, 1);
  noOfStaffCell.value = 'No. of Staff';
  noOfStaffCell.font = { bold: true, size: 10 };
  noOfStaffCell.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };

  // Footer: Prepared By / Approved By
  rowIdx += 2;
  sheet.getCell(rowIdx, 1).value = `Prepared By:  Sign: ____________   Name: ${roster.preparedBy.name || '________________'}   ID: ${roster.preparedBy.id || '________'}`;
  sheet.getCell(rowIdx, 1).font = { bold: true, size: 10 };

  sheet.getCell(rowIdx, Math.floor(totalCols / 2) + 2).value =
    `Approved By:  Sign: ____________   Name: ${roster.approvedBy.name || '________________'}   ID: ${roster.approvedBy.id || '________'}`;
  sheet.getCell(rowIdx, Math.floor(totalCols / 2) + 2).font = { bold: true, size: 10 };

  // Column widths
  sheet.getColumn(1).width = 6;
  sheet.getColumn(2).width = 22;
  sheet.getColumn(3).width = 12;
  for (let d = 1; d <= days; d++) {
    sheet.getColumn(3 + d).width = 4.2;
  }
  sheet.getColumn(totalCols).width = 16;

  const buffer = await workbook.xlsx.writeBuffer();
  const blob = new Blob([buffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  const url = URL.createObjectURL(blob);
  const safeUnit = (roster.unit || 'Ward').replace(/[\\/:*?"<>|]/g, '_');
  const a = document.createElement('a');
  a.href = url;
  a.download = `Nura_${safeUnit}_DutyRoster_${roster.year}_${String(roster.month).padStart(2, '0')}.xlsx`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}
