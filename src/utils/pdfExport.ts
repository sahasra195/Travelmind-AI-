import { jsPDF } from 'jspdf';
import type { BudgetBreakdown, DayPlan, ExchangeRatesData } from '../types/travel.ts';
import {
  convertUsdToCurrency,
  getConversionContext,
} from './currency.ts';

export interface PdfTripData {
  title: string;
  startingLocation: string;
  destinationName: string;
  departureDate: string;
  returnDate: string;
  travellersCount: number;
  travelType: string;
  totalBudget: number;
  currency: string;
  estimatedTotalUsd: number;
  overview: string;
  budgetBreakdown: BudgetBreakdown;
  travelTips: string[];
  days: DayPlan[];
  fxRates?: ExchangeRatesData | null;
  language?: string;
}

function hasNonWinAnsiScript(text: string): boolean {
  return /[^\x09\x0A\x0D\x20-\x7E\xA0-\xFF₹€£•·—–→‘’“”]/.test(text);
}

function collectTripText(trip: PdfTripData): string {
  const parts = [
    trip.title,
    trip.startingLocation,
    trip.destinationName,
    trip.overview,
    ...trip.travelTips,
    ...trip.days.flatMap((d) => [
      d.themeTitle,
      d.accommodationSuggestion,
      d.transportationSuggestion,
      ...d.morningActivities.flatMap((a) => [a.title, a.description, a.location]),
      ...d.afternoonActivities.flatMap((a) => [a.title, a.description, a.location]),
      ...d.eveningActivities.flatMap((a) => [a.title, a.description, a.location]),
      ...d.restaurants.flatMap((r) => [r.name, r.cuisine, r.specialty]),
    ]),
  ];
  return parts.join(' ');
}

function sanitizePdfLatinText(input: string): string {
  return String(input || '')
    .replace(/₹/g, 'INR ')
    .replace(/€/g, 'EUR ')
    .replace(/£/g, 'GBP ')
    .replace(/[•·]/g, '-')
    .replace(/[—–]/g, '-')
    .replace(/→/g, '->')
    .replace(/[‘’]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/[^\x20-\x7E\xA0-\xFF]/g, '');
}

function formatMoneyPdf(amount: number, currency: string, allowUnicodeSymbol = false): string {
  const code = (currency || 'USD').toUpperCase();
  const formatted = Math.round(amount).toLocaleString('en-US');
  if (allowUnicodeSymbol) {
    if (code === 'INR') return `₹${formatted}`;
    if (code === 'EUR') return `€${formatted}`;
    if (code === 'GBP') return `£${formatted}`;
  }
  if (code === 'INR') return `INR ${formatted}`;
  if (code === 'EUR') return `EUR ${formatted}`;
  if (code === 'GBP') return `GBP ${formatted}`;
  if (code === 'CAD') return `CA$${formatted}`;
  if (code === 'AUD') return `A$${formatted}`;
  return `$${formatted}`;
}

interface PdfLineBlock {
  text: string;
  size: number;
  color: string;
  bold?: boolean;
  spacingAfter?: number;
  dividerBefore?: boolean;
}

function buildPdfBlocks(trip: PdfTripData, unicodeMode: boolean): PdfLineBlock[] {
  const conv = getConversionContext(trip.currency, trip.fxRates ?? null);
  const displayEst = (usdVal: number) => {
    if (conv.canConvert && conv.rate) {
      return `${formatMoneyPdf(convertUsdToCurrency(usdVal, conv.rate), conv.targetCurrency, unicodeMode)}`;
    }
    return `$${Math.round(usdVal).toLocaleString('en-US')} USD`;
  };

  const blocks: PdfLineBlock[] = [];
  blocks.push({
    text: trip.overview,
    size: 10.5,
    color: '#1E293B',
    spacingAfter: 8,
  });

  if (conv.canConvert && conv.rate) {
    const convertedTotal = convertUsdToCurrency(trip.estimatedTotalUsd, conv.rate);
    const fxNote =
      conv.targetCurrency === 'USD'
        ? 'Base currency USD'
        : `${conv.rateLabel}${conv.timestamp ? ` (${conv.timestamp})` : ''}`;
    blocks.push({
      text: `Estimated Total: ${formatMoneyPdf(convertedTotal, conv.targetCurrency, unicodeMode)} vs Target Budget: ${formatMoneyPdf(trip.totalBudget, conv.targetCurrency, unicodeMode)}`,
      size: 10,
      color: '#2563EB',
      bold: true,
    });
    blocks.push({
      text: `Planning estimates only (not live booking quotes) - ${fxNote}`,
      size: 8.5,
      color: '#475569',
      spacingAfter: 6,
    });
  } else {
    blocks.push({
      text: `Target Budget: ${formatMoneyPdf(trip.totalBudget, trip.currency, unicodeMode)} | AI Plan Estimate: $${trip.estimatedTotalUsd.toLocaleString('en-US')} USD`,
      size: 10,
      color: '#2563EB',
      bold: true,
    });
    blocks.push({
      text: `Live ${trip.currency} FX conversion unavailable - target budget and USD estimates are shown separately.`,
      size: 8.5,
      color: '#B45309',
      spacingAfter: 6,
    });
  }

  const b = trip.budgetBreakdown;
  blocks.push({
    text: `Budget Breakdown (Est.): Transport ${displayEst(b.transportation)} | Stay ${displayEst(b.accommodation)} | Food ${displayEst(b.food)} | Activities ${displayEst(b.activities)} | Shopping ${displayEst(b.shopping)} | Other ${displayEst(b.other)}`,
    size: 9.5,
    color: '#475569',
    spacingAfter: 12,
  });

  for (const day of trip.days) {
    blocks.push({
      text: `Day ${day.dayNumber}: ${day.themeTitle} (${day.dateLabel}) - Est. ${displayEst(day.estimatedDayCostUsd)}`,
      size: 12,
      color: '#0F172A',
      bold: true,
      dividerBefore: true,
      spacingAfter: 4,
    });

    const addSlot = (label: string, items: typeof day.morningActivities) => {
      if (!items.length) return;
      blocks.push({ text: label, size: 10, color: '#2563EB', bold: true });
      for (const act of items) {
        blocks.push({
          text: `- ${act.time} - ${act.title} (${act.location}, ~${displayEst(act.estimatedCostUsd)}): ${act.description}`,
          size: 9.5,
          color: '#1E293B',
        });
      }
    };

    addSlot('Morning', day.morningActivities);
    addSlot('Afternoon', day.afternoonActivities);
    addSlot('Evening', day.eveningActivities);

    if (day.restaurants.length > 0) {
      blocks.push({ text: 'Recommended Dining', size: 10, color: '#2563EB', bold: true });
      for (const r of day.restaurants) {
        blocks.push({
          text: `- ${r.name} (${r.cuisine}, ${r.priceRange}, ~${displayEst(r.estimatedCostUsd)}): ${r.specialty}`,
          size: 9.5,
          color: '#1E293B',
        });
      }
    }

    blocks.push({ text: `Stay: ${day.accommodationSuggestion}`, size: 9.5, color: '#334155' });
    blocks.push({
      text: `Transit: ${day.transportationSuggestion}`,
      size: 9.5,
      color: '#334155',
      spacingAfter: 8,
    });
  }

  if (trip.travelTips.length > 0) {
    blocks.push({
      text: 'Travel Tips',
      size: 11,
      color: '#0F172A',
      bold: true,
      dividerBefore: true,
    });
    for (const tip of trip.travelTips) {
      blocks.push({ text: `- ${tip}`, size: 9.5, color: '#334155' });
    }
  }

  return blocks;
}

function wrapCanvasText(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string[] {
  const words = String(text || '').split(/\s+/);
  const lines: string[] = [];
  let current = '';

  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (ctx.measureText(candidate).width <= maxWidth) {
      current = candidate;
    } else {
      if (current) lines.push(current);
      if (ctx.measureText(word).width > maxWidth) {
        let slice = '';
        for (const ch of word) {
          if (ctx.measureText(slice + ch).width > maxWidth) {
            lines.push(slice);
            slice = ch;
          } else {
            slice += ch;
          }
        }
        current = slice;
      } else {
        current = word;
      }
    }
  }
  if (current) lines.push(current);
  return lines.length > 0 ? lines : [''];
}

function buildUnicodeCanvasPdf(trip: PdfTripData): jsPDF {
  const doc = new jsPDF({ unit: 'pt', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const scale = 2;
  const margin = 44;
  const maxWidth = pageWidth - margin * 2;
  const fontStack =
    '"Noto Sans Telugu", "Noto Sans Devanagari", "Kohinoor Telugu", "Kohinoor Devanagari", "Plus Jakarta Sans", system-ui, -apple-system, sans-serif';

  const newPageCanvas = () => {
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(pageWidth * scale);
    canvas.height = Math.round(pageHeight * scale);
    const ctx = canvas.getContext('2d')!;
    ctx.scale(scale, scale);
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, pageWidth, pageHeight);
    ctx.textBaseline = 'alphabetic';
    return { canvas, ctx };
  };

  let { canvas, ctx } = newPageCanvas();
  const canvases: HTMLCanvasElement[] = [canvas];

  // Header Banner
  ctx.fillStyle = '#E0F2FE';
  ctx.fillRect(0, 0, pageWidth, 92);
  ctx.fillStyle = '#2563EB';
  ctx.font = `700 10.5px ${fontStack}`;
  ctx.fillText('TRAVELMIND AI  |  PERSONALIZED ITINERARY', margin, 30);

  ctx.fillStyle = '#0F172A';
  ctx.font = `700 18px ${fontStack}`;
  const titleLines = wrapCanvasText(ctx, trip.title, maxWidth).slice(0, 2);
  let headerY = 54;
  for (const tl of titleLines) {
    ctx.fillText(tl, margin, headerY);
    headerY += 20;
  }

  ctx.fillStyle = '#334155';
  ctx.font = `400 9.5px ${fontStack}`;
  ctx.fillText(
    `${trip.startingLocation} -> ${trip.destinationName}  |  ${trip.departureDate} to ${trip.returnDate}  |  ${trip.travellersCount} Traveller(s)`,
    margin,
    82
  );

  let y = 114;
  const ensurePageSpace = (needed: number) => {
    if (y + needed > pageHeight - 44) {
      const next = newPageCanvas();
      canvas = next.canvas;
      ctx = next.ctx;
      canvases.push(canvas);
      y = 48;
    }
  };

  const blocks = buildPdfBlocks(trip, true);
  for (const block of blocks) {
    if (block.dividerBefore) {
      ensurePageSpace(30);
      ctx.strokeStyle = '#BAE6FD';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(margin, y);
      ctx.lineTo(pageWidth - margin, y);
      ctx.stroke();
      y += 16;
    }

    ctx.font = `${block.bold ? '700' : '400'} ${block.size}px ${fontStack}`;
    ctx.fillStyle = block.color;
    const lines = wrapCanvasText(ctx, block.text, maxWidth);
    const lineHeight = block.size + 6;
    for (const line of lines) {
      ensurePageSpace(lineHeight + 4);
      ctx.fillText(line, margin, y);
      y += lineHeight;
    }
    if (block.spacingAfter) {
      y += block.spacingAfter;
    }
  }

  canvases.forEach((pgCanvas, idx) => {
    if (idx > 0) doc.addPage();
    const imgData = pgCanvas.toDataURL('image/png');
    doc.addImage(imgData, 'PNG', 0, 0, pageWidth, pageHeight);
  });

  return doc;
}

function buildLatinVectorPdf(trip: PdfTripData): jsPDF {
  const doc = new jsPDF({ unit: 'pt', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 44;
  const maxWidth = pageWidth - margin * 2;
  let y = 52;

  const ensureSpace = (needed = 40) => {
    if (y + needed > pageHeight - 48) {
      doc.addPage();
      y = 48;
    }
  };

  const hexToRgb = (hex: string): [number, number, number] => {
    const clean = hex.replace('#', '');
    return [
      parseInt(clean.slice(0, 2), 16) || 15,
      parseInt(clean.slice(2, 4), 16) || 23,
      parseInt(clean.slice(4, 6), 16) || 42,
    ];
  };

  doc.setFillColor(224, 242, 254);
  doc.rect(0, 0, pageWidth, 88, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(37, 99, 235);
  doc.text('TRAVELMIND AI  |  PERSONALIZED ITINERARY', margin, 32);

  doc.setFontSize(20);
  doc.setTextColor(15, 23, 42);
  doc.text(sanitizePdfLatinText(trip.title.slice(0, 65)), margin, 58);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.setTextColor(51, 65, 85);
  doc.text(
    sanitizePdfLatinText(
      `${trip.startingLocation} -> ${trip.destinationName}  |  ${trip.departureDate} to ${trip.returnDate}  |  ${trip.travellersCount} Traveller(s)`
    ),
    margin,
    76
  );

  y = 112;
  const blocks = buildPdfBlocks(trip, false);
  for (const block of blocks) {
    if (block.dividerBefore) {
      ensureSpace(40);
      doc.setDrawColor(186, 230, 253);
      doc.line(margin, y, pageWidth - margin, y);
      y += 16;
    }
    const [r, g, b] = hexToRgb(block.color);
    doc.setFont('helvetica', block.bold ? 'bold' : 'normal');
    doc.setFontSize(block.size);
    doc.setTextColor(r, g, b);
    const lines = doc.splitTextToSize(sanitizePdfLatinText(block.text), maxWidth) as string[];
    for (const line of lines) {
      ensureSpace(block.size + 6);
      doc.text(line, margin, y);
      y += block.size + 5;
    }
    if (block.spacingAfter) y += block.spacingAfter;
  }

  return doc;
}

export function createItineraryPdfDocument(trip: PdfTripData): jsPDF {
  const needsUnicodeCanvas =
    typeof document !== 'undefined' &&
    (trip.language === 'Telugu' ||
      trip.language === 'Hindi' ||
      hasNonWinAnsiScript(collectTripText(trip)));

  if (needsUnicodeCanvas) {
    return buildUnicodeCanvasPdf(trip);
  }
  return buildLatinVectorPdf(trip);
}

export function downloadItineraryPdf(trip: PdfTripData) {
  const doc = createItineraryPdfDocument(trip);
  const safeFile = trip.destinationName
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  doc.save(`travelmind-${safeFile || 'itinerary'}.pdf`);
}
