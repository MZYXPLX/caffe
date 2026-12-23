'use client';

import './print.css';

import type { ReactNode } from 'react';

import {
  cardLink,
  CARDS_PER_PAGE,
  GET_LINK,
  pagesOf,
  TABLE_CODES_PER_PAGE,
  type PrintedCard,
} from '@/lib/cards';
import { qrCode } from '@/lib/qr';

/** The white edge a camera needs around a code, in modules. */
const QUIET = 2;

function QrCode({ value, label }: { value: string; label: string }) {
  const { size, path } = qrCode(value);
  const side = size + QUIET * 2;
  return (
    <svg
      className="print-qr"
      viewBox={`${-QUIET} ${-QUIET} ${side} ${side}`}
      role="img"
      aria-label={label}
      shapeRendering="crispEdges"
    >
      <path d={path} fill="#000000" />
    </svg>
  );
}

/** Three cups, one of them punched: the app's punch card, in its pink. */
function Cups() {
  return (
    <svg width="17mm" height="5mm" viewBox="0 0 68 20" aria-hidden="true" fill="none">
      {[0, 24, 48].map((x, at) => (
        <g key={x} transform={`translate(${x} 0)`} strokeWidth="1.5" strokeLinejoin="round">
          <path
            d="M2 4h11v8a5 5 0 0 1-5 5H7a5 5 0 0 1-5-5zM13 6h1.5a2.5 2.5 0 0 1 0 5H13"
            stroke={at === 0 ? '#FF7ABF' : '#8B96A0'}
          />
        </g>
      ))}
    </svg>
  );
}

export function PrintButton({ children }: { children: ReactNode }) {
  return (
    <button type="button" className="button" onClick={() => window.print()}>
      {children}
    </button>
  );
}

/** One-time cards, eight to a page. The codes come from team_make_cards and are nowhere else. */
export function CardSheet({ cafeName, cards }: { cafeName: string; cards: PrintedCard[] }) {
  return (
    <div className="print-sheet">
      {pagesOf(cards, CARDS_PER_PAGE).map((page) => (
        <div className="print-page cards" key={page[0]?.number}>
          {page.map((card) => (
            <div className="print-item" key={card.number}>
              <QrCode value={cardLink(card.code)} label={`Code of card ${card.number}`} />
              <div className="print-words">
                <p className="print-name">{cafeName}</p>
                <Cups />
                <p>
                  Scan this with your phone to get your punches. It works once, on the day you get
                  it.
                </p>
                <p className="print-foot">
                  <b>Commotion</b> · Card {card.number}
                </p>
              </div>
            </div>
          ))}
        </div>
      ))}
    </div>
  );
}

/** The plain code for tables and the counter, four to a page, all the same. */
export function TableCodeSheet({ cafeName }: { cafeName: string }) {
  return (
    <div className="print-sheet">
      <div className="print-page table-codes">
        {Array.from({ length: TABLE_CODES_PER_PAGE }, (_, at) => (
          <div className="print-item" key={at}>
            <QrCode value={GET_LINK} label="Code that opens the Commotion app’s page" />
            <div className="print-words">
              <p className="print-name">{cafeName}</p>
              <Cups />
              <p>
                Every drink is a punch on your card. Scan this to get the app, then show your code
                at the counter when you pay.
              </p>
              <p className="print-foot">
                <b>Commotion</b> · thecommotion.app
              </p>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
