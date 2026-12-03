'use strict';
/* tv_v708eng（版面组 B：TB1 / TB4 / TB8 / TB11 / JP8 / L2 / JP15 / 字体；规格 §2.10–§2.12 / §4.1）。第 0 步空壳，断言由版面组写在本文件。
   E1  TAB 与联排五线谱连音组数、延长号数相等，Δx=0（fixtures/v708/tb_staff_tuplet、tb_fermata；V708.tabTup）
   E2  纯 tk（起点 tech 为空）进联排弧 / MusicXML tie / MIDI 不重发 note-on；带 tech 的同弦同品 tk 不算（V708.tieK）
   E3  第 2 轨起 TAB 拍号（V708.tabTs）
   E4  presetTech M2 / M3 合法、presetDuet 第二行法文原词与 1231|1231|345-|345- 按音节对位
   E5  简谱段号「1.」与首字左缘净距 ≥2、层行不印段号（V708.jpVerse / V708.l2）
   E6  页头 data-hdtempo 热区按字形实测（V708.hdrQ）
   E7  字体子集含新字（ǎěǐǒǔ ǖǘǚǜ 等）、base64 ≤60 000 B */
module.exports = {
  seg: 'eng', owner: '版面组', ids: ['E1', 'E2', 'E3', 'E4', 'E5', 'E6', 'E7'],
  run: async ctx => {}
};
