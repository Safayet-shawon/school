/** Draws a small picture that is clearly not a real paper, for trying the form out. */
export async function sampleFile(title: string): Promise<File> {
  const canvas = document.createElement('canvas');
  canvas.width = 480;
  canvas.height = 320;
  const pen = canvas.getContext('2d')!;
  pen.fillStyle = '#eaf1fc';
  pen.fillRect(0, 0, 480, 320);
  pen.strokeStyle = '#7f8ea8';
  pen.setLineDash([10, 8]);
  pen.lineWidth = 3;
  pen.strokeRect(14, 14, 452, 292);
  pen.fillStyle = '#14243b';
  pen.textAlign = 'center';
  pen.font = '600 44px sans-serif';
  pen.fillText('SAMPLE', 240, 150);
  pen.font = '24px sans-serif';
  pen.fillText(title, 240, 200, 420);
  const blob = await new Promise<Blob>((resolve) =>
    canvas.toBlob((made) => resolve(made!), 'image/png'),
  );
  return new File([blob], 'sample.png', { type: 'image/png' });
}
