import type { MessageKey } from "./messages";
import { helpScreenshot, type HelpScreenshot } from "./helpScreenshots";

type HelpBlock =
  | { readonly kind: "paragraph"; readonly textKey: MessageKey }
  | { readonly kind: "list"; readonly itemKeys: readonly MessageKey[] }
  | {
      readonly kind: "link";
      readonly href: string;
      readonly textKey: MessageKey;
    }
  | { readonly kind: "screenshot"; readonly shot: HelpScreenshot };

type HelpSection = {
  readonly idKey: MessageKey;
  readonly titleKey: MessageKey;
  readonly blocks: readonly HelpBlock[];
};

export const HELP_SECTIONS: readonly HelpSection[] = [
  {
    idKey: "help.what.id",
    titleKey: "help.what.title",
    blocks: [
      { kind: "paragraph", textKey: "help.what.p1" },
      { kind: "paragraph", textKey: "help.what.p2" },
      { kind: "paragraph", textKey: "help.what.p3" },
    ],
  },
  {
    idKey: "help.start.id",
    titleKey: "help.start.title",
    blocks: [
      { kind: "paragraph", textKey: "help.start.p1" },
      {
        kind: "list",
        itemKeys: [
          "help.start.li1",
          "help.start.li2",
          "help.start.li3",
          "help.start.li4",
        ],
      },
      {
        kind: "screenshot",
        shot: helpScreenshot(
          {
            kind: "locale",
            ja: "home-ja.webp",
            en: "home-en.webp",
          },
          "help.start.imgAlt"
        ),
      },
    ],
  },
  {
    idKey: "help.roles.id",
    titleKey: "help.roles.title",
    blocks: [
      { kind: "paragraph", textKey: "help.roles.p1" },
      { kind: "paragraph", textKey: "help.roles.p2" },
      { kind: "paragraph", textKey: "help.roles.p3" },
      {
        kind: "screenshot",
        shot: helpScreenshot(
          { kind: "shared", file: "instruction-memo.webp" },
          "help.roles.imgAlt"
        ),
      },
    ],
  },
  {
    idKey: "help.operator.id",
    titleKey: "help.operator.title",
    blocks: [
      { kind: "paragraph", textKey: "help.operator.p1" },
      {
        kind: "list",
        itemKeys: [
          "help.operator.li1",
          "help.operator.li2",
          "help.operator.li3",
          "help.operator.li4",
          "help.operator.li5",
          "help.operator.li6",
          "help.operator.li7",
          "help.operator.li8",
          "help.operator.li9",
          "help.operator.li10",
          "help.operator.li11",
          "help.operator.li12",
          "help.operator.li13",
          "help.operator.li14",
        ],
      },
      {
        kind: "screenshot",
        shot: helpScreenshot(
          { kind: "shared", file: "operator-controls.webp" },
          "help.operator.imgAltControls"
        ),
      },
      {
        kind: "screenshot",
        shot: helpScreenshot(
          { kind: "shared", file: "operator-panel.webp" },
          "help.operator.imgAlt"
        ),
      },
    ],
  },
  {
    idKey: "help.radar.id",
    titleKey: "help.radar.title",
    blocks: [
      { kind: "paragraph", textKey: "help.radar.p1" },
      { kind: "paragraph", textKey: "help.radar.p2" },
      {
        kind: "list",
        itemKeys: [
          "help.radar.li1",
          "help.radar.li2",
          "help.radar.li3",
          "help.radar.li4",
        ],
      },
      {
        kind: "screenshot",
        shot: helpScreenshot(
          { kind: "shared", file: "controller-radar.webp" },
          "help.radar.imgAlt"
        ),
      },
    ],
  },
  {
    idKey: "help.weather.id",
    titleKey: "help.weather.title",
    blocks: [
      { kind: "paragraph", textKey: "help.weather.p1" },
      { kind: "paragraph", textKey: "help.weather.p2" },
      { kind: "paragraph", textKey: "help.weather.p3" },
      { kind: "paragraph", textKey: "help.weather.p4" },
      { kind: "paragraph", textKey: "help.weather.p5" },
      { kind: "paragraph", textKey: "help.weather.p6" },
      { kind: "paragraph", textKey: "help.weather.p7" },
      {
        kind: "screenshot",
        shot: helpScreenshot(
          { kind: "shared", file: "weather-radar.webp" },
          "help.weather.imgAlt"
        ),
      },
    ],
  },
  {
    idKey: "help.fps.id",
    titleKey: "help.fps.title",
    blocks: [
      { kind: "paragraph", textKey: "help.fps.p1" },
      {
        kind: "screenshot",
        shot: helpScreenshot(
          {
            kind: "locale",
            ja: "flight-plan-setup-ja.webp",
            en: "flight-plan-setup-en.webp",
          },
          "help.fps.imgAlt"
        ),
      },
    ],
  },
  {
    idKey: "help.session.id",
    titleKey: "help.session.title",
    blocks: [
      { kind: "paragraph", textKey: "help.session.p1" },
      { kind: "paragraph", textKey: "help.session.p2" },
      { kind: "paragraph", textKey: "help.session.p3" },
      {
        kind: "screenshot",
        shot: helpScreenshot(
          { kind: "shared", file: "session-recording.webp" },
          "help.session.imgAlt"
        ),
      },
    ],
  },
  {
    idKey: "help.open.id",
    titleKey: "help.open.title",
    blocks: [
      { kind: "paragraph", textKey: "help.open.p1" },
      { kind: "paragraph", textKey: "help.open.p2" },
      {
        kind: "link",
        href: "https://github.com/HorusATC/Horus",
        textKey: "help.open.repo",
      },
      { kind: "paragraph", textKey: "help.open.p4" },
    ],
  },
];
