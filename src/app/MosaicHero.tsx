'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import styles from './MosaicHero.module.css';

type MosaicMap = {
  cols: number;
  rows: number;
  width: number;
  height: number;
  mobileCrop: { left: number; width: number };
  count: number;
  cells: number[];
};

type Hover = {
  index: number;
  x: number;
  y: number;
  cell: { left: number; top: number; size: number };
};

const MOBILE_QUERY = '(max-width: 700px)';
const PREVIEW_WIDTH = 220;

const pad = (index: number) => String(index).padStart(3, '0');
const photoSrc = (index: number) => '/mosaic/photos/' + pad(index) + '.webp';
const thumbSrc = (index: number) => '/mosaic/thumbs/' + pad(index) + '.webp';
/** 휴대폰 화면에는 720px(평균 35KB)이면 충분하다. 원본은 1280px(평균 78KB). */
const mediumSrc = (index: number) => '/mosaic/medium/' + pad(index) + '.webp';
const viewerSrc = (index: number) =>
  typeof window !== 'undefined' && window.matchMedia(MOBILE_QUERY).matches ? mediumSrc(index) : photoSrc(index);

/** 앞뒤 사진을 미리 받아 두어 넘길 때 바로 뜨게 한다. */
function preload(src: string) {
  const image = new Image();
  image.decoding = 'async';
  image.src = src;
}

/** object-position 값("62% 50%")을 0~1 비율로 바꾼다. */
function positionRatio(value: string, axis: 0 | 1) {
  const part = value.split(' ')[axis] ?? '50%';
  return part.endsWith('%') ? parseFloat(part) / 100 : 0.5;
}

/**
 * 히어로 배경 모자이크. 마우스를 올리면 그 칸에 쓰인 대회 사진을 작게 미리 보여주고,
 * 누르면 조금 더 크게 띄운다. 칸 지도(public/mosaic/map.json)는 hanmaum-photos/tools/mosaic.swift 결과에서 만든다.
 */
export default function MosaicHero({ className }: { className?: string }) {
  const imgRef = useRef<HTMLImageElement>(null);
  const mapRef = useRef<MosaicMap | null>(null);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const frameRef = useRef(0);
  const [hover, setHover] = useState<Hover | null>(null);
  const [photo, setPhoto] = useState<number | null>(null);
  const [loaded, setLoaded] = useState<number | null>(null);

  const loadMap = useCallback(async () => {
    if (!mapRef.current) mapRef.current = await fetch('/mosaic/map.json').then((r) => r.json());
    return mapRef.current!;
  }, []);

  // 첫 화면이 다 뜬 뒤 칸 지도를 미리 받아 둔다 (약 20KB).
  useEffect(() => {
    const id = window.setTimeout(() => { void loadMap(); }, 1500);
    return () => window.clearTimeout(id);
  }, [loadMap]);

  /**
   * 화면 좌표 ↔ 모자이크 원본 좌표 변환.
   * object-fit: cover, object-position, 모바일 세로 크롭, 진입 애니메이션 중의 확대까지 반영한다.
   */
  const geometry = useCallback(() => {
    const img = imgRef.current;
    const map = mapRef.current;
    if (!img || !map || !img.naturalWidth) return null;
    const rect = img.getBoundingClientRect();
    const scale = Math.max(rect.width / img.naturalWidth, rect.height / img.naturalHeight);
    const pos = getComputedStyle(img).objectPosition;
    const originX = rect.left + (rect.width - img.naturalWidth * scale) * positionRatio(pos, 0);
    const originY = rect.top + (rect.height - img.naturalHeight * scale) * positionRatio(pos, 1);
    const mobile = window.matchMedia(MOBILE_QUERY).matches;
    const srcLeft = mobile ? map.mobileCrop.left : 0;
    const srcWidth = mobile ? map.mobileCrop.width : map.width;
    // 모자이크 원본 1px이 화면에서 몇 px인지
    const px = scale * (img.naturalWidth / srcWidth);
    const cellSize = map.width / map.cols;
    return { map, rect, originX, originY, srcLeft, px, cellSize };
  }, []);

  const cellAt = useCallback((clientX: number, clientY: number) => {
    const g = geometry();
    if (!g) return null;
    const { map } = g;
    if (clientX < g.rect.left || clientY < g.rect.top || clientX > g.rect.right || clientY > g.rect.bottom) return null;
    const x = g.srcLeft + (clientX - g.originX) / g.px;
    const y = (clientY - g.originY) / g.px;
    const col = Math.floor(x / g.cellSize);
    const row = Math.floor(y / g.cellSize);
    if (col < 0 || row < 0 || col >= map.cols || row >= map.rows) return null;
    return {
      index: map.cells[row * map.cols + col],
      cell: {
        left: g.originX + (col * g.cellSize - g.srcLeft) * g.px,
        top: g.originY + row * g.cellSize * g.px,
        size: g.cellSize * g.px,
      },
    };
  }, [geometry]);

  const onMouseMove = useCallback((event: React.MouseEvent) => {
    if (!window.matchMedia('(hover: hover)').matches) return;
    const { clientX, clientY } = event;
    cancelAnimationFrame(frameRef.current);
    frameRef.current = requestAnimationFrame(() => {
      const hit = cellAt(clientX, clientY);
      setHover(hit ? { ...hit, x: clientX, y: clientY } : null);
    });
  }, [cellAt]);

  const onMouseLeave = useCallback(() => {
    cancelAnimationFrame(frameRef.current);
    setHover(null);
  }, []);

  const onClick = useCallback(async (event: React.MouseEvent) => {
    await loadMap();
    const hit = cellAt(event.clientX, event.clientY);
    if (hit) { setHover(null); setPhoto(hit.index); }
  }, [cellAt, loadMap]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (photo != null && !dialog.open) dialog.showModal();
    if (photo == null && dialog.open) dialog.close();
  }, [photo]);

  // 사진 창이 열려 있을 때 좌우 화살표로 다른 사진을 넘겨 볼 수 있다.
  useEffect(() => {
    if (photo == null) return;
    const onKey = (event: KeyboardEvent) => {
      const count = mapRef.current?.count ?? 0;
      if (!count) return;
      if (event.key === 'ArrowRight') setPhoto((p) => (p == null ? p : (p + 1) % count));
      if (event.key === 'ArrowLeft') setPhoto((p) => (p == null ? p : (p - 1 + count) % count));
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [photo]);

  // 사진을 열면 앞뒤 사진의 작은 판과 큰 판을 미리 받아 둔다.
  useEffect(() => {
    const count = mapRef.current?.count ?? 0;
    if (photo == null || !count) return;
    for (const next of [(photo + 1) % count, (photo - 1 + count) % count]) {
      preload(thumbSrc(next));
      preload(viewerSrc(next));
    }
  }, [photo]);

  const count = mapRef.current?.count ?? 0;

  // 미리보기는 커서 오른쪽 아래에 두고, 화면 끝에 닿으면 반대편으로 넘긴다.
  let previewStyle: React.CSSProperties | undefined;
  if (hover) {
    const gap = 18;
    const height = PREVIEW_WIDTH * 0.75 + 30;
    const left = hover.x + gap + PREVIEW_WIDTH > window.innerWidth ? hover.x - gap - PREVIEW_WIDTH : hover.x + gap;
    const top = hover.y + gap + height > window.innerHeight ? hover.y - gap - height : hover.y + gap;
    previewStyle = { left, top, width: PREVIEW_WIDTH };
  }

  return (
    <>
      <picture className={className} onClick={onClick} onMouseMove={onMouseMove} onMouseLeave={onMouseLeave} onMouseEnter={loadMap}
        onTouchStart={() => { void loadMap(); }}>
        <source media={MOBILE_QUERY} srcSet="/images/hero-mosaic-mobile.webp" />
        <img
          ref={imgRef}
          src="/images/hero-mosaic-1440.webp"
          srcSet="/images/hero-mosaic-1440.webp 1440w, /images/hero-mosaic-2560.webp 2560w"
          sizes="100vw"
          alt="2026 군산시 한마음 탁구대회 사진 수백 장을 이어 붙여 만든, 탁구 치는 두 선수의 모자이크 그림. 그림을 누르면 그 자리의 사진을 볼 수 있습니다."
          fetchPriority="high"
        />
      </picture>

      {hover && (
        <>
          <span
            className={styles.cellMark}
            style={{ left: hover.cell.left, top: hover.cell.top, width: hover.cell.size, height: hover.cell.size }}
            aria-hidden="true"
          />
          <span className={styles.preview} style={previewStyle} aria-hidden="true">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={thumbSrc(hover.index)} alt="" />
            <span>{hover.index + 1} / {count}</span>
          </span>
        </>
      )}

      <dialog
        ref={dialogRef}
        className={styles.viewer}
        aria-label="한마음 탁구대회 사진"
        onClose={() => setPhoto(null)}
        onClick={(event) => { if (event.target === event.currentTarget) setPhoto(null); }}
      >
        {photo != null && (
          <figure className={styles.figure}>
            <button type="button" autoFocus className={styles.close} aria-label="닫기" onClick={() => setPhoto(null)}>×</button>
            {/* 작은 사진(이미 받아 둔 썸네일)을 먼저 보여주고, 큰 사진이 다 오면 그 위에 덮는다. */}
            <div className={styles.frame}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img className={styles.thumb} src={thumbSrc(photo)} alt="" aria-hidden="true" />
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img key={photo} className={styles.full} data-ready={loaded === photo ? '' : undefined}
                src={viewerSrc(photo)} alt={'2026 군산시 한마음 탁구대회 사진 ' + (photo + 1)}
                decoding="async" onLoad={() => setLoaded(photo)}
                ref={(el) => { if (el?.complete && el.naturalWidth) setLoaded(photo); }} />
            </div>
            <figcaption>
              <span>2026 군산시 한마음 탁구대회</span>
              <span className={styles.counter}>{photo + 1} / {count}</span>
            </figcaption>
            <button type="button" className={styles.prev} aria-label="이전 사진"
              onClick={() => setPhoto((photo - 1 + count) % count)}>‹</button>
            <button type="button" className={styles.next} aria-label="다음 사진"
              onClick={() => setPhoto((photo + 1) % count)}>›</button>
          </figure>
        )}
      </dialog>
    </>
  );
}
