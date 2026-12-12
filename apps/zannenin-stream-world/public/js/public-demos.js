// 公開してよいデモだけを登録する。key と public/demos/ 内のフォルダ名をそろえる。
export const PUBLIC_DEMOS = {
  standard: '通常版',
  pachislot: 'パチスロ演出 LT',
};

const wait = (seconds) => new Promise((resolve) => setTimeout(resolve, seconds * 1000));

export async function playLecturedDemo(key, { overlay, setMode, setCamera, speak, audio, setVideoVolume }) {
  const base = `demos/${key}/`;
  const response = await fetch(`${base}lecture.json`);
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  const { slides, lines } = await response.json();
  overlay.resetForDemo();
  overlay.setSlides(slides.map((slide) => ({
    title: slide.title,
    image: slide.image ? base + slide.image : undefined,
  })));
  await setMode('sermon');
  await wait(2);

  let previousSlide = 0;
  for (const line of lines) {
    const slide = line.slide - 1;
    if (line.studio) {
      await setMode('confession');
      setCamera('close');
      await wait(1);
      continue;
    }
    if (slide !== previousSlide && slide >= 0) {
      overlay.renderSlide(slide);
      previousSlide = slide;
      await wait(0.7);
    }
    if (line.video) {
      await playVideo(base + line.video, { audio, setVideoVolume });
      continue;
    }
    speak({
      text: line.text,
      audioUrl: base + line.audio,
      gesture: line.gesture,
      expression: line.expression,
      holdSubtitle: 0.3,
    });
    await wait(line.seconds + 0.4);
  }
}

async function playVideo(src, { audio, setVideoVolume }) {
  const video = document.createElement('video');
  video.className = 'lecture-video';
  video.playsInline = true;
  video.controls = true;
  setVideoVolume(video);
  const finished = new Promise((resolve) => {
    video.addEventListener('ended', () => resolve(true), { once: true });
    video.addEventListener('error', () => resolve(false), { once: true });
  });
  const { bgm } = audio.levels;
  audio.set({ bgm: 0 });
  document.getElementById('slide-body').replaceChildren(video);
  video.src = src;
  // 自動再生が制限されたときは、動画の再生ボタンで続きを始められる。
  video.play().catch(() => {});
  try {
    if (!await finished) throw new Error('本編の映像を読み込めませんでした');
  } finally {
    video.remove();
    audio.set({ bgm });
  }
}
