/** Hindi dub of the spoken walkthrough. Made once with Sarvam Content Studio and served as a static file.
    Cue times are subtitle segments, not word timings. They match walkthrough-hi.vtt. */
export const walkthroughDub = {
  url: "/audio/walkthrough-hi.mp3",
  duration: 19.413,
  cues: [
    { start: 0.571, end: 2.277, text: "स्क्रोल सेंसेई में स्वागत है।" },
    { start: 2.747, end: 6.351, text: "मनपसंद किताब अपलोड करो, छोटे पाठ समझो," },
    { start: 6.434, end: 10.757, text: "पसंदीदा भाषा में सीखो, और चैप्टर ब्लिट्ज़ से परख करो।" },
    { start: 11.355, end: 16.731, text: "इनाम पाओ, अपना रीडिंग स्ट्रीक बनाओ, और अपने दोस्तों को चुनौती दो।" },
    { start: 16.814, end: 19.413, text: "डूम स्क्रॉलिंग छोड़ो और आगे बढ़ो।" },
  ],
};

/** The line being spoken. A pause keeps the previous line, and the first line shows before playback. */
export function cueAt(seconds: number) {
  return Math.max(0, walkthroughDub.cues.findLastIndex((cue) => cue.start <= seconds));
}
