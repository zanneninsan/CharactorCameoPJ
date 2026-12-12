// 公開してよいデモだけを登録する。key と public/demos/ 内のフォルダ名をそろえる。
export const PUBLIC_DEMOS = {
  standard: '通常版',
  pachislot: 'パチスロ演出 LT',
  mask: '人物マスクの3週間',
};

const wait = (seconds) => new Promise((resolve) => setTimeout(resolve, seconds * 1000));

export async function playLecturedDemo(key, { overlay, setMode, setCamera, speak, audio, setVideoVolume }) {
  const base = `demos/${key}/`;
  const response = await fetch(`${base}lecture.json`);
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  const { slides, lines, gaps } = await response.json();
  overlay.resetForDemo();
  overlay.setSlides(slides.map((slide) => ({
    title: slide.title,
    sub: slide.sub,
    image: slide.image ? base + slide.image : undefined,
  })));
  await setMode('sermon');
  await wait(2);

  let embeddedVideo;
  function showComparison(index) {
    const comparison = slides[index].comparison;
    if (!comparison) return;
    const image = document.querySelector('#slide-body img');
    const frame = document.createElement('div');
    frame.className = 'lecture-comparison';
    const video = document.createElement('video');
    video.src = base + comparison.src;
    video.muted = true;
    video.loop = true;
    video.playsInline = true;
    for (const edge of ['left', 'top', 'width', 'height']) video.style[edge] = `${comparison[edge]}%`;
    image.replaceWith(frame);
    frame.append(image, video);
    video.play().catch(() => {});
    embeddedVideo = video;
  }

  let previousSlide = 0;
  showComparison(previousSlide);
  for (const line of lines) {
    const slide = line.slide - 1;
    if (line.studio) {
      await setMode('confession');
      setCamera('close');
      await wait(1);
      continue;
    }
    if (slide !== previousSlide && slide >= 0) {
      embeddedVideo?.pause();
      overlay.renderSlide(slide);
      showComparison(slide);
      previousSlide = slide;
      await wait(gaps?.slide ?? 0.7);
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
    await wait(line.seconds + (gaps?.line ?? 0.4));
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
  const body = document.getElementById('slide-body');
  const playButton = document.createElement('button');
  playButton.className = 'lecture-play';
  playButton.type = 'button';
  playButton.textContent = '本編を再生';
  playButton.hidden = true;
  body.replaceChildren(video, playButton);
  video.src = src;
  // 自動再生が制限されたときは、スマホでも押せる位置に再生ボタンを出す。
  video.addEventListener('playing', () => { playButton.hidden = true; }, { once: true });
  playButton.addEventListener('click', () => {
    video.play().catch(() => { playButton.textContent = 'もう一度再生'; });
  });
  video.play().catch(() => { playButton.hidden = false; });
  try {
    if (!await finished) throw new Error('本編の映像を読み込めませんでした');
  } finally {
    video.remove();
    playButton.remove();
    audio.set({ bgm });
  }
}
