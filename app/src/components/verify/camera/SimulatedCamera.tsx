// The camera of the simulated world: a drawn face that does as it is asked, or one of the things that
// go wrong. The same screen, the same following of turns and the same buttons run on it, so the whole
// path can be played where there is no camera.
import { useEffect, useImperativeHandle, useRef, useState } from 'react';

import type { FaceSeen } from '../../../lib/verify/turns';
import { SimFace } from './SimFace';
import type { FaceCameraProps } from './types';

const LOOK_MS = 100;
/** The face takes in what was asked, then turns this many degrees each look. */
const THINKS_MS = 600;
const STEP = 9;
const FULL = 45;
/** How far into the recording the "call" comes. */
const CALL_MS = 1500;

export function SimulatedCamera(props: FaceCameraProps) {
  const { active, asked, scene, ref } = props;
  const latest = useRef(props);
  useEffect(() => {
    latest.current = props;
  });
  const [yaw, setYaw] = useState(0);
  const now = useRef(0);
  const startedAt = useRef<number | null>(null);
  const askedAt = useRef(0);
  const faces = scene === 'noFace' ? 0 : scene === 'twoFaces' ? 2 : 1;

  useEffect(() => {
    askedAt.current = Date.now();
  }, [asked]);

  useEffect(() => {
    if (!active) return;
    if (scene === 'broken') return latest.current.onStopped('failed');
    latest.current.onReady();
    const timer = setInterval(() => {
      const { asked: turn, onFaces, onStopped } = latest.current;
      const goal =
        scene === 'still' || !turn || turn === 'straight' ? 0 : turn === 'left' ? FULL : -FULL;
      if (Date.now() - askedAt.current >= THINKS_MS) {
        const by = Math.max(-STEP, Math.min(STEP, goal - now.current));
        now.current += by;
        if (by) setYaw(now.current);
      }
      onFaces(Array.from({ length: faces }, (): FaceSeen => ({ yaw: now.current, size: 1 })));
      const began = startedAt.current;
      if (scene === 'call' && began !== null && Date.now() - began >= CALL_MS) {
        startedAt.current = null;
        onStopped('interrupted');
      }
    }, LOOK_MS);
    return () => clearInterval(timer);
  }, [active, scene, faces]);

  useImperativeHandle(
    ref,
    () => ({
      record: async () => {
        startedAt.current = Date.now();
      },
      finish: async () => {
        const seconds = (Date.now() - (startedAt.current ?? Date.now())) / 1000;
        startedAt.current = null;
        return { uri: 'simulated', seconds, type: 'video/mp4', simulated: true };
      },
      cancel: async () => {
        startedAt.current = null;
      },
    }),
    [],
  );

  return <SimFace yaw={yaw} faces={faces} />;
}
