import type * as THREE from 'three';
import type { PropKind } from '../config/stages';
import {
  chairModel,
  coneModel,
  copierModel,
  counterModel,
  crateModel,
  deskModel,
  monitorModel,
  plantModel,
  shelfModel,
  tableModel,
} from './models';

export interface PropSpec {
  name: string;
  w: number;
  d: number;
  h: number;
  hp: number;
  cost: number;
  color: number;
  solid: boolean;
  geo: () => THREE.BufferGeometry;
}

/** 壊せる備品。w/d は当たり判定、cost は損壊額（円） */
export const PROPS: Record<PropKind, PropSpec> = {
  desk: {
    name: '事務机',
    w: 1.7,
    d: 0.8,
    h: 0.75,
    hp: 26,
    cost: 48000,
    color: 0xb8bcc4,
    solid: true,
    geo: deskModel,
  },
  monitor: {
    name: 'モニター',
    w: 0.7,
    d: 0.2,
    h: 1.35,
    hp: 9,
    cost: 32000,
    color: 0x60c8ff,
    solid: false,
    geo: monitorModel,
  },
  shelf: {
    name: '書類棚',
    w: 1.5,
    d: 0.55,
    h: 2.0,
    hp: 34,
    cost: 65000,
    color: 0xa8b0ba,
    solid: true,
    geo: shelfModel,
  },
  plant: {
    name: '観葉植物',
    w: 0.6,
    d: 0.6,
    h: 1.4,
    hp: 12,
    cost: 9800,
    color: 0x3aa050,
    solid: true,
    geo: plantModel,
  },
  copier: {
    name: '複合機',
    w: 1.0,
    d: 0.8,
    h: 1.0,
    hp: 44,
    cost: 980000,
    color: 0xe4e6ea,
    solid: true,
    geo: copierModel,
  },
  counter: {
    name: '受付カウンター',
    w: 3.0,
    d: 0.9,
    h: 1.05,
    hp: 60,
    cost: 240000,
    color: 0xc08a50,
    solid: true,
    geo: counterModel,
  },
  cone: {
    name: '三角コーン',
    w: 0.4,
    d: 0.4,
    h: 0.7,
    hp: 5,
    cost: 1200,
    color: 0xff5a10,
    solid: false,
    geo: coneModel,
  },
  chair: {
    name: '椅子',
    w: 0.6,
    d: 0.6,
    h: 0.9,
    hp: 8,
    cost: 18000,
    color: 0x3060a0,
    solid: false,
    geo: () => chairModel().build(),
  },
  table: {
    name: '会議机',
    w: 2.6,
    d: 3.4,
    h: 0.75,
    hp: 70,
    cost: 160000,
    color: 0xb88a5c,
    solid: true,
    geo: tableModel,
  },
  crate: {
    name: 'ジャンク品の箱',
    w: 1.1,
    d: 0.9,
    h: 0.9,
    hp: 16,
    cost: 8800,
    color: 0xc89858,
    solid: true,
    geo: crateModel,
  },
};
