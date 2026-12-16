export interface ExamCertificateParams {
  candidateName: string;
  bnWpm: number;
  bnAccuracy: number;
  enWpm: number;
  enAccuracy: number;
  passed: boolean;
  dateLabel: string;
  strokeBreakdown?: {
    languageLabel: string;
    elapsedLabel: string;
    charsWithoutSpaces: number;
    correctCharsWithoutSpaces: number;
    wpmWithoutSpaces: number;
    charsWithSpaces: number;
    correctCharsWithSpaces: number;
    wpmWithSpaces: number;
  };
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

export function downloadExamCertificatePng(params: ExamCertificateParams): void {
  const hasStrokeBreakdown = Boolean(params.strokeBreakdown);
  const width = 1400;
  const height = hasStrokeBreakdown ? 940 : 840;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  // Outer backdrop
  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(0, 0, width, height);

  // Inner card border
  drawRoundedRect(ctx, 36, 36, width - 72, height - 72, 24);
  ctx.fillStyle = '#ffffff';
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = '#1e3a8a';
  ctx.stroke();

  // Subtle decorative inner frame
  drawRoundedRect(ctx, 50, 50, width - 100, height - 100, 16);
  ctx.lineWidth = 1;
  ctx.strokeStyle = '#cbd5e1';
  ctx.stroke();

  // Top Header Band
  drawRoundedRect(ctx, 50, 50, width - 100, 150, 16);
  ctx.fillStyle = '#172554';
  ctx.fill();

  ctx.fillStyle = '#93c5fd';
  ctx.font = '600 20px "SolaimanLipi", "Inter", sans-serif';
  ctx.fillText('BestType · চাকরির টাইপিং পরীক্ষা সিমুলেশন', 96, 104);

  ctx.fillStyle = '#ffffff';
  ctx.font = '700 38px "SolaimanLipi", "Inter", sans-serif';
  ctx.fillText('টাইপিং দক্ষতা মূল্যায়ন সনদ ও ফলাফল', 96, 156);

  // Status Stamp on Top Right
  const badgeColor = params.passed ? '#059669' : '#d97706';
  const badgeBg = params.passed ? '#ecfdf5' : '#fffbeb';
  const badgeText = params.passed ? 'উত্তীর্ণ · PASSED' : 'আরও অনুশীলন প্রয়োজন';
  drawRoundedRect(ctx, width - 380, 92, 285, 66, 12);
  ctx.fillStyle = badgeBg;
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = badgeColor;
  ctx.stroke();

  ctx.fillStyle = badgeColor;
  ctx.font = '700 22px "SolaimanLipi", "Inter", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(badgeText, width - 237, 132);
  ctx.textAlign = 'left';

  // Candidate Metadata
  ctx.fillStyle = '#475569';
  ctx.font = '500 20px "SolaimanLipi", "Inter", sans-serif';
  ctx.fillText('পরীক্ষার্থীর নাম:', 96, 252);

  ctx.fillStyle = '#0f172a';
  ctx.font = '700 32px "SolaimanLipi", "Inter", sans-serif';
  ctx.fillText(params.candidateName || 'শিক্ষার্থী', 96, 294);

  ctx.fillStyle = '#475569';
  ctx.font = '500 20px "SolaimanLipi", "Inter", sans-serif';
  ctx.textAlign = 'right';
  ctx.fillText(`তারিখ: ${params.dateLabel}`, width - 96, 260);
  ctx.fillText(
    params.strokeBreakdown
      ? `ভাষা: ${params.strokeBreakdown.languageLabel} · সময়: ${params.strokeBreakdown.elapsedLabel}`
      : 'পরীক্ষার ধরণ: বাংলা + ইংরেজি যৌথ পরীক্ষা',
    width - 96,
    294
  );
  ctx.textAlign = 'left';

  // Divider
  ctx.strokeStyle = '#e2e8f0';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(96, 326);
  ctx.lineTo(width - 96, 326);
  ctx.stroke();

  // Two Result Panels: Bangla & English (or Without Space & With Space)
  const cardW = 582;
  const cardH = 248;
  const cardY = 356;

  // Panel 1: Bangla Typing
  drawRoundedRect(ctx, 96, cardY, cardW, cardH, 16);
  ctx.fillStyle = '#f8fafc';
  ctx.fill();
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = params.bnWpm >= 20 && params.bnAccuracy >= 80 ? '#10b981' : '#cbd5e1';
  ctx.stroke();

  ctx.fillStyle = '#1e3a8a';
  ctx.font = '700 24px "SolaimanLipi", "Inter", sans-serif';
  ctx.fillText('১. বাংলা টাইপিং পরীক্ষা', 130, cardY + 50);

  ctx.fillStyle = '#64748b';
  ctx.font = '500 18px "SolaimanLipi", "Inter", sans-serif';
  ctx.fillText('মানদণ্ড: ন্যূনতম ২০ WPM ও সর্বোচ্চ ৫% ভুল', 130, cardY + 82);

  ctx.fillStyle = '#0f172a';
  ctx.font = '700 58px "JetBrains Mono", "Inter", monospace';
  ctx.fillText(`${params.bnWpm}`, 130, cardY + 158);
  ctx.fillStyle = '#475569';
  ctx.font = '600 20px "SolaimanLipi", "Inter", sans-serif';
  ctx.fillText('WPM (নিট গতি)', 130, cardY + 192);

  ctx.fillStyle = params.bnAccuracy >= 95 ? '#047857' : '#b45309';
  ctx.font = '700 48px "JetBrains Mono", "Inter", monospace';
  ctx.fillText(`${params.bnAccuracy.toFixed(1)}%`, 380, cardY + 156);
  ctx.fillStyle = '#475569';
  ctx.font = '600 20px "SolaimanLipi", "Inter", sans-serif';
  ctx.fillText('সঠিকতা', 380, cardY + 192);

  // Panel 2: English Typing
  const enX = width - 96 - cardW;
  drawRoundedRect(ctx, enX, cardY, cardW, cardH, 16);
  ctx.fillStyle = '#f8fafc';
  ctx.fill();
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = params.enWpm >= 20 && params.enAccuracy >= 95 ? '#10b981' : '#cbd5e1';
  ctx.stroke();

  ctx.fillStyle = '#1e3a8a';
  ctx.font = '700 24px "SolaimanLipi", "Inter", sans-serif';
  ctx.fillText('২. ইংরেজি টাইপিং পরীক্ষা', enX + 34, cardY + 50);

  ctx.fillStyle = '#64748b';
  ctx.font = '500 18px "SolaimanLipi", "Inter", sans-serif';
  ctx.fillText('মানদণ্ড: ন্যূনতম ২০ WPM ও সর্বোচ্চ ৫% ভুল', enX + 34, cardY + 82);

  ctx.fillStyle = '#0f172a';
  ctx.font = '700 58px "JetBrains Mono", "Inter", monospace';
  ctx.fillText(`${params.enWpm}`, enX + 34, cardY + 158);
  ctx.fillStyle = '#475569';
  ctx.font = '600 20px "Inter", sans-serif';
  ctx.fillText('WPM (Net Speed)', enX + 34, cardY + 192);

  ctx.fillStyle = params.enAccuracy >= 95 ? '#047857' : '#b45309';
  ctx.font = '700 48px "JetBrains Mono", "Inter", monospace';
  ctx.fillText(`${params.enAccuracy.toFixed(1)}%`, enX + 284, cardY + 156);
  ctx.fillStyle = '#475569';
  ctx.font = '600 20px "SolaimanLipi", "Inter", sans-serif';
  ctx.fillText('Accuracy', enX + 284, cardY + 192);

  // Dual Stroke Breakdown Strip (Without Space & With Space, 5 Character = 1 Word ÷ Time)
  if (params.strokeBreakdown) {
    const sb = params.strokeBreakdown;
    const stripY = 632;
    const stripW = (width - 96 * 2 - 28) / 2;
    const stripH = 190;

    // Without Space Box
    drawRoundedRect(ctx, 96, stripY, stripW, stripH, 14);
    ctx.fillStyle = '#eff6ff';
    ctx.fill();
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = '#93c5fd';
    ctx.stroke();

    ctx.fillStyle = '#1e3a8a';
    ctx.font = '700 22px "SolaimanLipi", "Inter", sans-serif';
    ctx.fillText('Without Space (Space ছাড়া স্ট্রোক হিসাব)', 124, stripY + 42);

    ctx.fillStyle = '#334155';
    ctx.font = '500 19px "SolaimanLipi", "Inter", sans-serif';
    ctx.fillText(
      `মোট Character: ${sb.charsWithoutSpaces}  |  সঠিক Character: ${sb.correctCharsWithoutSpaces}`,
      124,
      stripY + 84
    );
    ctx.fillText(
      `শব্দ রূপান্তর (${sb.correctCharsWithoutSpaces} ÷ 5): ${(sb.correctCharsWithoutSpaces / 5).toFixed(2)} Word`,
      124,
      stripY + 118
    );

    ctx.fillStyle = '#1d4ed8';
    ctx.font = '700 26px "JetBrains Mono", "Inter", monospace';
    ctx.fillText(`গতি (Without Space): ${sb.wpmWithoutSpaces.toFixed(2)} WPM`, 124, stripY + 162);

    // With Space Box
    const rightStripX = 96 + stripW + 28;
    drawRoundedRect(ctx, rightStripX, stripY, stripW, stripH, 14);
    ctx.fillStyle = '#ecfdf5';
    ctx.fill();
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = '#6ee7b7';
    ctx.stroke();

    ctx.fillStyle = '#065f46';
    ctx.font = '700 22px "SolaimanLipi", "Inter", sans-serif';
    ctx.fillText('With Space (Space সহ স্ট্রোক হিসাব)', rightStripX + 28, stripY + 42);

    ctx.fillStyle = '#334155';
    ctx.font = '500 19px "SolaimanLipi", "Inter", sans-serif';
    ctx.fillText(
      `মোট Character: ${sb.charsWithSpaces}  |  সঠিক Character: ${sb.correctCharsWithSpaces}`,
      rightStripX + 28,
      stripY + 84
    );
    ctx.fillText(
      `শব্দ রূপান্তর (${sb.correctCharsWithSpaces} ÷ 5): ${(sb.correctCharsWithSpaces / 5).toFixed(2)} Word`,
      rightStripX + 28,
      stripY + 118
    );

    ctx.fillStyle = '#047857';
    ctx.font = '700 26px "JetBrains Mono", "Inter", monospace';
    ctx.fillText(
      `গতি (With Space): ${sb.wpmWithSpaces.toFixed(2)} WPM`,
      rightStripX + 28,
      stripY + 162
    );
  }

  // Footer Bar
  ctx.fillStyle = '#64748b';
  ctx.font = '500 18px "SolaimanLipi", "Inter", sans-serif';
  ctx.fillText(
    'BestType · বাংলা ও ইংরেজি টাইপিং অনুশীলন স্টুডিও (৫ Character = ১ Word ÷ সময়)',
    96,
    height - 92
  );

  ctx.fillStyle = '#1e3a8a';
  ctx.font = '700 19px "SolaimanLipi", "Inter", sans-serif';
  ctx.textAlign = 'right';
  ctx.fillText('সর্বনিম্ন যোগ্যতা: ২০+ WPM ও সর্বোচ্চ ৫% ভুল', width - 96, height - 92);

  const dataUrl = canvas.toDataURL('image/png');
  const link = document.createElement('a');
  link.href = dataUrl;
  link.download = `besttype-exam-result-${Date.now()}.png`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}
