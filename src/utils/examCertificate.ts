export interface ExamCertificateParams {
  candidateName: string;
  bnWpm: number;
  bnAccuracy: number;
  enWpm: number;
  enAccuracy: number;
  passed: boolean;
  dateLabel: string;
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
  const width = 1200;
  const height = 760;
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
  drawRoundedRect(ctx, 50, 50, width - 100, 140, 16);
  ctx.fillStyle = '#172554';
  ctx.fill();

  ctx.fillStyle = '#93c5fd';
  ctx.font = '600 18px "Hind Siliguri", "Inter", sans-serif';
  ctx.fillText('যোবায়েরগতি · চাকরির টাইপিং পরীক্ষা সিমুলেশন', 92, 102);

  ctx.fillStyle = '#ffffff';
  ctx.font = '700 34px "Hind Siliguri", "Inter", sans-serif';
  ctx.fillText('টাইপিং দক্ষতা মূল্যায়ন সনদ ও ফলাফল', 92, 148);

  // Status Stamp on Top Right
  const badgeColor = params.passed ? '#059669' : '#d97706';
  const badgeBg = params.passed ? '#ecfdf5' : '#fffbeb';
  const badgeText = params.passed ? 'উত্তীর্ণ · PASSED' : 'আরও অনুশীলন প্রয়োজন';
  drawRoundedRect(ctx, width - 350, 88, 260, 62, 12);
  ctx.fillStyle = badgeBg;
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = badgeColor;
  ctx.stroke();

  ctx.fillStyle = badgeColor;
  ctx.font = '700 20px "Hind Siliguri", "Inter", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(badgeText, width - 220, 126);
  ctx.textAlign = 'left';

  // Candidate Metadata
  ctx.fillStyle = '#475569';
  ctx.font = '500 18px "Hind Siliguri", "Inter", sans-serif';
  ctx.fillText('পরীক্ষার্থীর নাম:', 92, 245);

  ctx.fillStyle = '#0f172a';
  ctx.font = '700 28px "Hind Siliguri", "Inter", sans-serif';
  ctx.fillText(params.candidateName || 'শিক্ষার্থী', 92, 282);

  ctx.fillStyle = '#475569';
  ctx.font = '500 18px "Hind Siliguri", "Inter", sans-serif';
  ctx.textAlign = 'right';
  ctx.fillText(`তারিখ: ${params.dateLabel}`, width - 92, 255);
  ctx.fillText('পরীক্ষার ধরণ: বাংলা + ইংরেজি যৌথ পরীক্ষা', width - 92, 285);
  ctx.textAlign = 'left';

  // Divider
  ctx.strokeStyle = '#e2e8f0';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(92, 315);
  ctx.lineTo(width - 92, 315);
  ctx.stroke();

  // Two Result Panels: Bangla & English
  const cardW = 488;
  const cardH = 230;
  const cardY = 345;

  // Bangla Panel
  drawRoundedRect(ctx, 92, cardY, cardW, cardH, 16);
  ctx.fillStyle = '#f8fafc';
  ctx.fill();
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = params.bnWpm >= 20 && params.bnAccuracy >= 85 ? '#10b981' : '#cbd5e1';
  ctx.stroke();

  ctx.fillStyle = '#1e3a8a';
  ctx.font = '700 22px "Hind Siliguri", "Inter", sans-serif';
  ctx.fillText('১. বাংলা টাইপিং পরীক্ষা', 124, cardY + 46);

  ctx.fillStyle = '#64748b';
  ctx.font = '500 16px "Hind Siliguri", "Inter", sans-serif';
  ctx.fillText('মানদণ্ড: ন্যূনতম ২০ WPM ও ৮৫% সঠিকতা', 124, cardY + 76);

  ctx.fillStyle = '#0f172a';
  ctx.font = '700 54px "JetBrains Mono", "Inter", monospace';
  ctx.fillText(`${params.bnWpm}`, 124, cardY + 148);
  ctx.fillStyle = '#475569';
  ctx.font = '600 18px "Inter", sans-serif';
  ctx.fillText('WPM (নিট গতি)', 124, cardY + 178);

  ctx.fillStyle = params.bnAccuracy >= 85 ? '#047857' : '#b45309';
  ctx.font = '700 44px "JetBrains Mono", "Inter", monospace';
  ctx.fillText(`${params.bnAccuracy.toFixed(1)}%`, 340, cardY + 146);
  ctx.fillStyle = '#475569';
  ctx.font = '600 18px "Hind Siliguri", "Inter", sans-serif';
  ctx.fillText('সঠিকতা', 340, cardY + 178);

  // English Panel
  const enX = width - 92 - cardW;
  drawRoundedRect(ctx, enX, cardY, cardW, cardH, 16);
  ctx.fillStyle = '#f8fafc';
  ctx.fill();
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = params.enWpm >= 30 && params.enAccuracy >= 85 ? '#10b981' : '#cbd5e1';
  ctx.stroke();

  ctx.fillStyle = '#1e3a8a';
  ctx.font = '700 22px "Hind Siliguri", "Inter", sans-serif';
  ctx.fillText('২. ইংরেজি টাইপিং পরীক্ষা', enX + 32, cardY + 46);

  ctx.fillStyle = '#64748b';
  ctx.font = '500 16px "Hind Siliguri", "Inter", sans-serif';
  ctx.fillText('মানদণ্ড: ন্যূনতম ৩০ WPM ও ৮৫% সঠিকতা', enX + 32, cardY + 76);

  ctx.fillStyle = '#0f172a';
  ctx.font = '700 54px "JetBrains Mono", "Inter", monospace';
  ctx.fillText(`${params.enWpm}`, enX + 32, cardY + 148);
  ctx.fillStyle = '#475569';
  ctx.font = '600 18px "Inter", sans-serif';
  ctx.fillText('WPM (Net Speed)', enX + 32, cardY + 178);

  ctx.fillStyle = params.enAccuracy >= 85 ? '#047857' : '#b45309';
  ctx.font = '700 44px "JetBrains Mono", "Inter", monospace';
  ctx.fillText(`${params.enAccuracy.toFixed(1)}%`, enX + 248, cardY + 146);
  ctx.fillStyle = '#475569';
  ctx.font = '600 18px "Hind Siliguri", "Inter", sans-serif';
  ctx.fillText('Accuracy', enX + 248, cardY + 178);

  // Footer Bar
  ctx.fillStyle = '#64748b';
  ctx.font = '500 16px "Hind Siliguri", "Inter", sans-serif';
  ctx.fillText(
    'যোবায়েরগতি · বাংলা ও ইংরেজি টাইপিং অনুশীলন স্টুডিও (স্বয়ংক্রিয়ভাবে প্রস্তুতকৃত ফলাফল কার্ড)',
    92,
    height - 96
  );

  ctx.fillStyle = '#1e3a8a';
  ctx.font = '700 18px "Hind Siliguri", "Inter", sans-serif';
  ctx.textAlign = 'right';
  ctx.fillText('সর্বনিম্ন যোগ্যতা: বাংলা ২০+ · ইংরেজি ৩০+ WPM', width - 92, height - 96);

  const dataUrl = canvas.toDataURL('image/png');
  const link = document.createElement('a');
  link.href = dataUrl;
  link.download = `jobayergoti-exam-result-${Date.now()}.png`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}
