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

const MOBILE_QUERY = '(max-width: 700px)';

function photoSrc(index: number) {
  return '/mosaic/photos/' + String(index).padStart(3, '0') + '.webp';
}

/** object-position 값("62% 50%")을 0~1 비율로 바꾼다. */
function positionRatio(value: string, axis: 0 | 1) {
  const part = value.split(' ')[axis] ?? '50%';
  return part.endsWith('%') ? parseFloat(part) / 100 : 0.5;
}

/**
 * 히어로 배경 모자이크. 그림 속 한 칸을 누르면 그 칸에 쓰인 대회 사진을 크게 보여준다.
 * 칸 지도(public/mosaic/map.json)는 hanmaum-photos/tools/mosaic.swift 결과에서 만든다.
 */
export default function MosaicHero({ className }: { className?: string }) {
  const imgRef = useRef<HTMLImageElement>(null);
  const mapRef = useRef<MosaicMap | null>(null);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [photo, setPhoto] = useState<number | null>(null);

  const loadMap = useCallback(async () => {
    if (!mapRef.current) mapRef.current = await fetch('/mosaic/map.json').then((r) => r.json());
    return mapRef.current!;
  }, []);

  // 화면에 그려진 위치(object-fit: cover, 진입 애니메이션 중의 확대 포함)를 모자이크 원본 좌표로 되돌린다.
  const cellAt = useCallback(async (clientX: number, clientY: number) => {
    const img = imgRef.current;
    if (!img || !img.naturalWidth) return null;
    const map = await loadMap();
    const rect = img.getBoundingClientRect();
    const scale = Math.max(rect.width / img.naturalWidth, rect.height / img.naturalHeight);
    const pos = getComputedStyle(img).objectPosition;
    const offsetX = (rect.width - img.naturalWidth * scale) * positionRatio(pos, 0);
    const offsetY = (rect.height - img.naturalHeight * scale) * positionRatio(pos, 1);
    let x = (clientX - rect.left - offsetX) / scale;
    let y = (clientY - rect.top - offsetY) / scale;
    if (x < 0 || y < 0 || x >= img.naturalWidth || y >= img.naturalHeight) return null;

    // 모바일은 가운데 선수 부분만 잘라낸 세로 이미지를 쓴다.
    const mobile = window.matchMedia(MOBILE_QUERY).matches;
    const srcLeft = mobile ? map.mobileCrop.left : 0;
    const srcWidth = mobile ? map.mobileCrop.width : map.width;
    x = srcLeft + x * (srcWidth / img.naturalWidth);
    y = y * (map.height / img.naturalHeight);

    const col = Math.floor(x / (map.width / map.cols));
    const row = Math.floor(y / (map.height / map.rows));
    if (col < 0 || row < 0 || col >= map.cols || row >= map.rows) return null;
    return map.cells[row * map.cols + col];
  }, [loadMap]);

  const onClick = useCallback(async (event: React.MouseEvent) => {
    const index = await cellAt(event.clientX, event.clientY);
    if (index != null) setPhoto(index);
  }, [cellAt]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (photo != null && !dialog.open) dialog.showModal();
    if (photo == null && dialog.open) dialog.close();
  }, [photo]);

  // 사진이 열려 있을 때 좌우 화살표로 다른 사진을 넘겨 볼 수 있다.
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

  const count = mapRef.current?.count ?? 0;

  return (
    <>
      <picture className={className} onClick={onClick} onMouseEnter={loadMap}>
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
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={photoSrc(photo)} alt={'2026 군산시 한마음 탁구대회 사진 ' + (photo + 1)} />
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
