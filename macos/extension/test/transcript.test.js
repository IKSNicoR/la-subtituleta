const test = require("node:test");
const assert = require("node:assert/strict");
const transcript = require("../js/transcript.js");

test("AssemblyAI marca cifras y mayúsculas internas con confianza baja", () => {
  const warnings = transcript.findConfidenceWarnings([
    { text: "La", start: 0, end: 0.1, confidence: 0.99 },
    { text: "cifra", start: 0.1, end: 0.2, confidence: 0.99 },
    { text: "400.000", start: 0.2, end: 0.4, confidence: 0.71 },
    { text: "y", start: 0.4, end: 0.5, confidence: 0.99 },
    { text: "Xinjiang", start: 0.5, end: 0.8, confidence: 0.62 }
  ], "assemblyai", 0.75);
  assert.deepEqual(warnings.map((warning) => warning.text), ["400.000", "Xinjiang"]);
  assert.deepEqual(warnings[0].reasons, ["number"]);
  assert.deepEqual(warnings[1].reasons, ["mid-sentence-capitalized"]);
  assert.deepEqual(transcript.findConfidenceWarnings([{ text: "400", confidence: 0.1 }], "deepgram", 0.75), []);
});

test("reflow balancea captions sin superar palabras por línea ni líneas", () => {
  const words = Array.from({ length: 13 }, (_, index) => ({
    text: `p${index + 1}`,
    start: index * 0.25,
    end: index * 0.25 + 0.2,
    confidence: 1
  }));
  const captions = transcript.captionize(words, { wordsPerLine: 3, lines: 2 });
  assert.equal(captions.length, 3);
  assert.deepEqual(captions.map((caption) => transcript.tokenize(caption.text).length), [5, 4, 4]);
  captions.forEach((caption) => {
    assert.ok(caption.text.split("\n").length <= 2);
    caption.text.split("\n").forEach((line) => assert.ok(transcript.tokenize(line).length <= 3));
  });
});

test("trece palabras en 6x2 se redistribuyen 7 y 6, nunca 12 y 1", () => {
  const words = "el mapa de la plata del deporte que está siendo redibujado o redefinido.".split(" ").map((text, index) => ({
    text,
    start: index * 0.25,
    end: index * 0.25 + 0.2,
    confidence: 0.9
  }));
  const captions = transcript.captionize(words, { wordsPerLine: 6, lines: 2 });
  assert.deepEqual(captions.map((caption) => transcript.tokenize(caption.text).length), [7, 6]);
  assert.equal(captions[0].text, "el mapa de la\nplata del deporte");
  assert.doesNotMatch(captions[0].text, /\b(?:y|o|de|que)$/i);
});

test("una línea admite dos palabras extra para no cortar una idea", () => {
  const words = "La gente compra la camiseta de Boca.".split(" ").map((text, index) => ({
    text, start: index * 0.3, end: index * 0.3 + 0.25
  }));
  const captions = transcript.captionize(words, { wordsPerLine: 6, lines: 1 });
  assert.equal(captions.length, 1);
  assert.equal(captions[0].text, "La gente compra la camiseta de Boca.");
});

test("un corte real prevalece aunque deje una preposición al final", () => {
  const words = "La gente compra la camiseta de Boca.".split(" ").map((text, index) => ({
    text, start: index * 0.3, end: index * 0.3 + 0.25
  }));
  const captions = transcript.captionize(words, {
    wordsPerLine: 6, lines: 1, hardBoundaries: [1.78]
  });
  assert.equal(captions.length, 2);
  assert.match(captions[0].text, /\bde$/i);
  assert.equal(captions[1].text, "Boca.");
});

test("penaliza captions huérfanos y velocidades de lectura extremas", () => {
  const words = Array.from({ length: 13 }, (_, index) => ({
    text: "palabra" + index, start: index * 0.24, end: index * 0.24 + 0.2
  }));
  const captions = transcript.captionize(words, { wordsPerLine: 6, lines: 2 });
  assert.ok(captions.every((caption) => caption.words.length > 1));
  assert.ok(captions.every((caption) => caption.text.replace(/\n/g, " ").length / (caption.end - caption.start) < 45));
});

test("una pausa media no deja Y también aislado", () => {
  const captions = transcript.captionize([
    { text: "Y", start: 0, end: 0.2 },
    { text: "también,", start: 0.2, end: 0.55 },
    { text: "vamos", start: 1.5, end: 1.8 },
    { text: "a", start: 1.8, end: 1.95 },
    { text: "verlo.", start: 1.95, end: 2.35 }
  ], { wordsPerLine: 6, lines: 2 });
  assert.equal(captions.length, 1);
  assert.equal(captions[0].text, "Y también, vamos a verlo.");
});

test("reflow corta ante silencios largos", () => {
  const words = [
    { text: "Hola", start: 0, end: 0.3 },
    { text: "mundo.", start: 0.35, end: 0.7 },
    { text: "Después", start: 2, end: 2.4 }
  ];
  const captions = transcript.captionize(words, { wordsPerLine: 8, lines: 2 });
  assert.equal(captions.length, 2);
  assert.equal(captions[0].text, "Hola mundo.");
});

test("SRT usa tiempo con milisegundos y CRLF", () => {
  const srt = transcript.toSrt([{ start: 61.005, end: 62.25, text: "Línea uno" }]);
  assert.match(srt, /^1\r\n00:01:01,005 --> 00:01:02,250\r\nLínea uno\r\n$/);
});

test("la puntuación de Speechmatics se adjunta a la palabra anterior", () => {
  const words = transcript.attachPunctuation([
    { text: "Hola", start: 0, end: 0.3 },
    { text: ",", start: 0.3, end: 0.31 },
    { text: "mundo", start: 0.4, end: 0.8 },
    { text: "!", start: 0.8, end: 0.81 }
  ]);
  assert.deepEqual(words.map((word) => word.text), ["Hola,", "mundo!"]);
});

test("una traducción se distribuye dentro del intervalo original", () => {
  const words = transcript.distributeText("Buenos días a todos", 10, 14, 0.9);
  assert.equal(words.length, 4);
  assert.equal(words[0].start, 10);
  assert.equal(words[3].end, 14);
  assert.equal(words[0].timingPrecision, "segment");
  assert.equal(words[0].timingSegmentStart, 10);
  assert.equal(words[3].timingSegmentEnd, 14);
});

test("la traducción conserva intervalos aproximados y corta al cambiar speaker", () => {
  const first = transcript.distributeText("Primera respuesta", 10, 12, 0.9, "A", {
    utteranceId: "translated:1", boundaryBefore: true, boundaryAfter: true
  });
  const second = transcript.distributeText("Segunda voz", 12, 14, 0.9, "B", {
    utteranceId: "translated:2", boundaryBefore: true, boundaryAfter: true
  });
  const captions = transcript.captionize(first.concat(second), { wordsPerLine: 6, lines: 2 });
  assert.equal(captions.length, 2);
  assert.equal(captions[0].end <= 12, true);
  assert.equal(captions[1].start >= 12, true);
  assert.equal(first[0].timingPrecision, "segment");
});

test("Speechmatics conserva la marca de final de oración al adjuntar puntuación", () => {
  const words = transcript.attachPunctuation([
    { text: "Terminó", start: 0, end: 0.4 },
    { text: ".", start: 0.4, end: 0.41, boundaryAfter: true, sentenceEnd: true }
  ]);
  assert.equal(words[0].text, "Terminó.");
  assert.equal(words[0].boundaryAfter, true);
  assert.equal(words[0].sentenceEnd, true);
});

test("un final corto del proveedor no deja dos palabras solas al inicio", () => {
  const captions = transcript.captionize([
    { text: "El", start: 0.06, end: 0.26, speaker: "S1" },
    { text: "fútbol.", start: 0.26, end: 0.54, speaker: "S1", boundaryAfter: true, sentenceEnd: true },
    { text: "Básicamente", start: 0.58, end: 1.14, speaker: "S1" },
    { text: "ha", start: 1.14, end: 1.3, speaker: "S1" },
    { text: "cambiado", start: 1.3, end: 2.1, speaker: "S1" },
    { text: "la", start: 2.1, end: 2.34, speaker: "S1" },
    { text: "imagen", start: 2.34, end: 2.74, speaker: "S1" }
  ], { wordsPerLine: 6, lines: 2 });
  assert.equal(captions.length, 1);
  assert.notEqual(captions[0].text, "El fútbol.");
  assert.equal(captions[0].words[1].softenedProviderBoundaryAfter, true);
});

test("los límites de la API y el speaker separan captions aunque no haya pausa", () => {
  const captions = transcript.captionize([
    { text: "Primera", start: 0, end: 0.25, speaker: "A", utteranceId: "u1" },
    { text: "frase", start: 0.25, end: 0.5, speaker: "A", utteranceId: "u1", boundaryAfter: true },
    { text: "Respuesta", start: 0.5, end: 0.8, speaker: "B", utteranceId: "u2", boundaryBefore: true }
  ], { wordsPerLine: 8, lines: 2 });
  assert.equal(captions.length, 2);
  assert.equal(captions[0].text, "Primera frase");
  assert.equal(captions[1].text, "Respuesta");
});

test("limpia devoluciones cortas pegadas al final de una frase", () => {
  const captions = transcript.captionize([
    { text: "hemos", start: 0, end: 0.2, speaker: "A" },
    { text: "puesto", start: 0.2, end: 0.4, speaker: "A" },
    { text: "nosotros", start: 0.4, end: 0.6, speaker: "A" },
    { text: "en", start: 0.6, end: 0.75, speaker: "A" },
    { text: "equipos", start: 0.75, end: 1.05, speaker: "A" },
    { text: "de", start: 1.05, end: 1.2, speaker: "A" },
    { text: "esports.", start: 1.2, end: 1.55, speaker: "A" },
    { text: "Ajá.", start: 1.72, end: 1.95, speaker: "B" }
  ], { wordsPerLine: 6, lines: 2, cleanBackchannels: true });

  assert.equal(captions.length, 1);
  assert.equal(captions[0].text.replace(/\s*\n\s*/g, " "), "hemos puesto nosotros en equipos de esports.");
  assert.doesNotMatch(captions[0].text, /Ajá/i);
});

test("limpia claro como devolución pegada al diálogo principal", () => {
  const captions = transcript.captionize([
    { text: "de", start: 0, end: 0.12, speaker: "A" },
    { text: "la", start: 0.12, end: 0.24, speaker: "A" },
    { text: "foto", start: 0.24, end: 0.48, speaker: "A" },
    { text: "para", start: 0.48, end: 0.7, speaker: "A" },
    { text: "el", start: 0.7, end: 0.82, speaker: "A" },
    { text: "board.", start: 0.82, end: 1.05, speaker: "A" },
    { text: "Claro.", start: 1.12, end: 1.35, speaker: "B" }
  ], { wordsPerLine: 6, lines: 2, cleanBackchannels: true });

  assert.equal(captions.length, 1);
  assert.equal(captions[0].text.replace(/\s*\n\s*/g, " "), "de la foto para el board.");
  assert.doesNotMatch(captions[0].text, /Claro/i);
});

test("con limpieza apagada conserva devoluciones cortas", () => {
  const captions = transcript.captionize([
    { text: "texto", start: 0, end: 0.3, speaker: "A" },
    { text: "principal.", start: 0.3, end: 0.6, speaker: "A" },
    { text: "Claro.", start: 0.8, end: 1, speaker: "B" }
  ], { wordsPerLine: 6, lines: 2, cleanBackchannels: false });

  assert.deepEqual(captions.map((caption) => caption.text), ["texto principal.", "Claro."]);
});

test("limpia palabras marcadas como disfluencia por el proveedor", () => {
  const clean = transcript.captionize([
    { text: "Eh", start: 0, end: 0.15, speaker: "A", disfluency: true },
    { text: "vamos", start: 0.15, end: 0.45, speaker: "A" }
  ], { wordsPerLine: 6, lines: 2, cleanBackchannels: true });
  assert.equal(clean[0].text, "vamos");

  const verbatim = transcript.captionize([
    { text: "Eh", start: 0, end: 0.15, speaker: "A", disfluency: true },
    { text: "vamos", start: 0.15, end: 0.45, speaker: "A" }
  ], { wordsPerLine: 6, lines: 2, cleanBackchannels: false });
  assert.match(verbatim[0].text, /Eh/);
});

test("los cortes de audio son obligatorios y los de video requieren una pausa natural", () => {
  const hard = transcript.captionize([
    { text: "antes", start: 3.5, end: 4.2 },
    { text: "después", start: 4.3, end: 4.7 }
  ], { wordsPerLine: 8, lines: 2, hardBoundaries: [4.25] });
  assert.equal(hard.length, 2);
  assert.equal(hard[0].end, 4.2);

  const softWithPause = transcript.captionize([
    { text: "plano", start: 5.5, end: 5.8 },
    { text: "nuevo", start: 6.05, end: 6.4 }
  ], { wordsPerLine: 8, lines: 2, softBoundaries: [6] });
  assert.equal(softWithPause.length, 2);

  const softWithoutPause = transcript.captionize([
    { text: "cambio", start: 5.7, end: 5.98 },
    { text: "visual", start: 6, end: 6.3 }
  ], { wordsPerLine: 8, lines: 2, softBoundaries: [6] });
  assert.equal(softWithoutPause.length, 1);
});

test("extrae por separado los cortes principales de audio y video", () => {
  const context = {
    activeSequenceId: "edit",
    sequences: [{
      id: "edit", projectItemId: "seq-edit", duration: 10,
      clips: [
        { trackType: "audio", trackIndex: 0, start: 0, end: 4, inPoint: 0, outPoint: 4, mediaPath: "a.wav", projectItemId: "a" },
        { trackType: "audio", trackIndex: 0, start: 4, end: 10, inPoint: 8, outPoint: 14, mediaPath: "a.wav", projectItemId: "a" },
        { trackType: "video", trackIndex: 0, start: 0, end: 6, inPoint: 0, outPoint: 6, mediaPath: "v.mp4", projectItemId: "v" },
        { trackType: "video", trackIndex: 0, start: 6, end: 10, inPoint: 20, outPoint: 24, mediaPath: "v.mp4", projectItemId: "v" }
      ]
    }]
  };
  assert.deepEqual(transcript.timelineEditBoundaries(context), { hard: [4], soft: [6], seamlessAudio: [] });
});

test("un corte técnico continuo no deja una palabra huérfana", () => {
  const context = {
    activeSequenceId: "edit",
    sequences: [{
      id: "edit", duration: 30, frameRate: 24,
      clips: [
        { trackType: "audio", trackIndex: 0, start: 0, end: 22.2916667, inPoint: 0, outPoint: 22.2916667, projectItemId: "media-1" },
        { trackType: "audio", trackIndex: 0, start: 22.2916667, end: 30, inPoint: 22.2916667, outPoint: 30, projectItemId: "media-1" }
      ]
    }]
  };
  const boundaries = transcript.timelineEditBoundaries(context);
  assert.deepEqual(boundaries.hard, []);
  assert.deepEqual(boundaries.seamlessAudio, [22.2916667]);
  const texts = ["En", "este", "video", "en", "mi", "canal", "de", "YouTube", "me", "ven", "hacerlo."];
  const words = texts.map((text, index) => ({
    text, start: 20.26 + index * 0.2, end: 20.44 + index * 0.2, speaker: "A"
  }));
  words[10].start = 22.24;
  words[10].end = 22.64;
  const captions = transcript.captionize(words, { wordsPerLine: 6, lines: 2, hardBoundaries: boundaries.hard });
  assert.equal(captions.length, 1);
  assert.equal(captions[0].text, "En este video en mi canal\nde YouTube me ven hacerlo.");
});

test("un límite dentro de una palabra no recorta ni separa el caption", () => {
  const captions = transcript.captionize([
    { text: "antes", start: 0, end: 1.2 },
    { text: "después", start: 1.3, end: 1.8 }
  ], { wordsPerLine: 6, lines: 1, hardBoundaries: [1] });
  assert.equal(captions.length, 1);
  assert.equal(captions[0].end, 1.8);
  assert.equal(captions[0].words[0].end, 1.2);
  assert.equal(captions[0].words[0].crossesTimelineBoundary, true);
});

test("los cortes dentro de El, Por e infantiles no crean palabras huérfanas", () => {
  const cases = [
    {
      boundary: 4.75475,
      words: [
        { text: "El", start: 4.66, end: 4.82, speaker: "S1" },
        { text: "caso", start: 4.82, end: 5.06, speaker: "S1" },
        { text: "de", start: 5.06, end: 5.18, speaker: "S1" },
        { text: "Salah", start: 5.18, end: 5.38, speaker: "S1" }
      ]
    },
    {
      boundary: 39.6229167,
      words: [
        { text: "Por", start: 39.54, end: 39.66, speaker: "S1" },
        { text: "ejemplo,", start: 39.66, end: 40.06, speaker: "S1" },
        { text: "Azerbaiyán", start: 40.06, end: 40.66, speaker: "S1" }
      ]
    },
    {
      boundary: 50.4670833,
      words: [
        { text: "las", start: 49.3, end: 49.46, speaker: "S1" },
        { text: "copas", start: 49.46, end: 49.66, speaker: "S1" },
        { text: "regionales", start: 49.66, end: 50.34, speaker: "S1" },
        { text: "infantiles.", start: 50.46, end: 50.94, speaker: "S1" }
      ]
    }
  ];
  cases.forEach(({ words, boundary }) => {
    const captions = transcript.captionize(words, { wordsPerLine: 6, lines: 2, hardBoundaries: [boundary] });
    assert.equal(captions.length, 1);
    assert.equal(captions.some((caption) => caption.words.length === 1), false);
    assert.equal(captions[0].words.some((word) => word.crossesTimelineBoundary), true);
  });
});

test("un corte de video dentro de hoy no separa A partir de", () => {
  const boundary = 13.3466667;
  const captions = transcript.captionize([
    { text: "A", start: 12.62, end: 12.74, speaker: "S1" },
    { text: "partir", start: 12.74, end: 12.94, speaker: "S1" },
    { text: "de", start: 12.94, end: 13.06, speaker: "S1" },
    { text: "hoy", start: 13.3, end: 13.54, speaker: "S1" },
    { text: "ya", start: 13.54, end: 13.7, speaker: "S1" },
    { text: "está", start: 13.7, end: 13.94, speaker: "S1" },
    { text: "normalizado.", start: 13.94, end: 14.7, speaker: "S1" }
  ], { wordsPerLine: 6, lines: 2, hardBoundaries: [boundary], softBoundaries: [boundary] });
  assert.equal(captions.length, 1);
  assert.match(captions[0].text.replace(/\n/g, " "), /^A partir de hoy/);
});

test("una pausa media orienta pero no desequilibra un bloque continuo", () => {
  const words = Array.from({ length: 12 }, (_, index) => ({
    text: "p" + (index + 1),
    start: index < 4 ? index * 0.2 : index * 0.2 + 0.25,
    end: index < 4 ? index * 0.2 + 0.18 : index * 0.2 + 0.43,
    speaker: "S1"
  }));
  const captions = transcript.captionize(words, { wordsPerLine: 6, lines: 1 });
  assert.deepEqual(captions.map((caption) => caption.words.length), [6, 6]);
});

test("doce más una palabras se redistribuyen y una respuesta intencional queda sola", () => {
  const words = Array.from({ length: 13 }, (_, index) => ({
    text: "p" + index, start: index * 0.2, end: index * 0.2 + 0.18, speaker: "A"
  }));
  const captions = transcript.captionize(words, { wordsPerLine: 6, lines: 2 });
  assert.ok(captions.every((caption) => caption.words.length > 1));
  const answer = transcript.captionize([
    { text: "¿Seguro?", start: 0, end: 0.5, speaker: "A" },
    { text: "No.", start: 0.6, end: 0.9, speaker: "B", boundaryBefore: true }
  ], { wordsPerLine: 6, lines: 2 });
  assert.equal(answer.at(-1).text, "No.");
});

test("en vertical redistribuye los in-out para evitar líneas visualmente envueltas", () => {
  const words = transcript.distributeText(
    "Tuve que dar una capacitación donde parte de la capacitación era mejorar",
    6.785,
    10.833,
    1
  );
  const captions = transcript.captionize(words, {
    wordsPerLine: 6,
    lines: 2,
    maxCharsPerLine: transcript.suggestedMaxCharsPerLine(1080, 1920)
  });

  assert.equal(transcript.suggestedMaxCharsPerLine(1080, 1920), 28);
  assert.ok(captions.length > 1);
  assert.equal(captions[0].start, 6.785);
  assert.equal(captions.at(-1).end, 10.833);
  assert.ok(captions[0].end < captions.at(-1).end);
  captions.forEach((caption) => {
    const lines = caption.text.split("\n");
    assert.ok(lines.length <= 2);
    lines.forEach((line) => {
      assert.ok(transcript.tokenize(line).length <= 6);
      assert.ok(line.length <= 28);
    });
  });
});

test("el límite visual de una línea prevalece sobre la cantidad de palabras", () => {
  const words = transcript.distributeText(
    "internacionalización audiovisual requiere decisiones editoriales precisas",
    0, 4, 1
  );
  const captions = transcript.captionize(words, {
    wordsPerLine: 6,
    lines: 1,
    maxCharsPerLine: 28
  });
  assert.ok(captions.length > 1);
  captions.forEach((caption) => {
    assert.doesNotMatch(caption.text, /\n/);
    assert.ok(caption.text.length <= 28 || transcript.tokenize(caption.text).length === 1);
    assert.ok(transcript.tokenize(caption.text).length <= 6);
  });
  assert.equal(transcript.suggestedMaxCharsPerLine(1920, 1080), 42);
});

test("calibra límites conservadores para 4:3, cuadrado y vertical", () => {
  assert.equal(transcript.suggestedMaxCharsPerLine(720, 576), 34);
  assert.equal(transcript.suggestedMaxCharsPerLine(1080, 1080), 30);
  assert.equal(transcript.suggestedMaxCharsPerLine(1080, 1350), 28);
  assert.equal(transcript.suggestedMaxCharsPerLine(1080, 1920), 28);

  const words = transcript.distributeText(
    "una frase deliberadamente extensa para comprobar el ajuste predeterminado",
    0, 4, 1
  );
  const captions = transcript.captionize(words, {
    wordsPerLine: 10,
    lines: 1,
    maxCharsPerLine: transcript.suggestedMaxCharsPerLine(720, 576)
  });
  assert.ok(captions.length > 1);
  captions.forEach((caption) => assert.ok(caption.text.length <= 34));
});

test("reflow desde SRT conserva el rango del corte y respeta una sola línea", () => {
  const source = [
    "1",
    "00:43:30,708 --> 00:43:32,583",
    "tengan siempre el ok del periodista.",
    "",
    "2",
    "00:43:32,708 --> 00:43:35,333",
    "Le voy a contar otro caso",
    "que me pasó con una redacción",
    ""
  ].join("\r\n");
  const parsed = transcript.parseSrt(source);
  const captions = transcript.captionize(transcript.captionsToWords(parsed), { wordsPerLine: 5, lines: 1 });

  assert.equal(captions[0].start, 2610.708);
  assert.equal(captions.at(-1).end, 2615.333);
  assert.match(captions[0].text, /^tengan siempre/);
  captions.forEach((caption) => {
    assert.doesNotMatch(caption.text, /\n/);
    assert.ok(transcript.tokenize(caption.text).length <= 7);
  });
});

test("reflow automático toma solo el tramo usado por la secuencia derivada", () => {
  const context = {
    activeSequenceId: "vertical",
    sequences: [
      {
        id: "original",
        projectItemId: "seq-original",
        name: "Entrevista completa",
        duration: 100,
        clips: [{
          trackType: "video", trackIndex: 0, start: 0, end: 100,
          inPoint: 200, outPoint: 300, mediaPath: "C:/media/entrevista.mp4", projectItemId: "media-1"
        }]
      },
      {
        id: "vertical",
        projectItemId: "seq-vertical",
        name: "Corte 9x16",
        duration: 10,
        clips: [{
          trackType: "video", trackIndex: 0, start: 0, end: 10,
          inPoint: 260, outPoint: 270, mediaPath: "C:/media/entrevista.mp4", projectItemId: "media-1"
        }]
      }
    ]
  };
  const words = [
    { text: "principio", start: 1, end: 1.4 },
    { text: "correcto", start: 61, end: 61.4 },
    { text: "final", start: 99, end: 99.4 }
  ];
  const mapped = transcript.mapWordsToSequence(words, context);

  assert.equal(mapped.sourceSequenceId, "original");
  assert.equal(mapped.targetSequenceName, "Corte 9x16");
  assert.deepEqual(mapped.words.map((word) => word.text), ["correcto"]);
  assert.equal(mapped.words[0].start, 1);
  assert.ok(Math.abs(mapped.words[0].end - 1.4) < 0.000001);
});

test("las palabras quedan ancladas al archivo fuente y sobreviven cambios posteriores", () => {
  const originalContext = {
    activeSequenceId: "original",
    sequences: [{
      id: "original", duration: 100,
      clips: [{ trackType: "video", trackIndex: 0, start: 0, end: 100, inPoint: 200, outPoint: 300, projectItemId: "media-1" }]
    }]
  };
  const anchored = transcript.anchorWordsToSource([
    { text: "estable", start: 65, end: 65.3 }
  ], originalContext, "original");
  const changedContext = {
    activeSequenceId: "vertical",
    sequences: [
      {
        id: "original", duration: 100,
        clips: [{ trackType: "video", trackIndex: 0, start: 0, end: 100, inPoint: 1000, outPoint: 1100, projectItemId: "media-1" }]
      },
      {
        id: "vertical", duration: 10,
        clips: [{ trackType: "video", trackIndex: 0, start: 0, end: 10, inPoint: 260, outPoint: 270, projectItemId: "media-1" }]
      }
    ]
  };
  const mapped = transcript.mapWordsToSequence(anchored, changedContext, "original");

  assert.equal(anchored[0].sourceStart, 265);
  assert.deepEqual(mapped.words.map((word) => word.text), ["estable"]);
  assert.equal(mapped.words[0].start, 5);
});

test("un transcript parcial conserva el offset del In y se ancla al material correcto", () => {
  const context = {
    activeSequenceId: "original",
    sequences: [{
      id: "original", duration: 120,
      clips: [{ trackType: "audio", trackIndex: 0, start: 0, end: 120, inPoint: 500, outPoint: 620, projectItemId: "media-1" }]
    }]
  };
  const shifted = transcript.offsetWords([{ text: "parcial", start: 0.5, end: 0.9 }], 60);
  const anchored = transcript.anchorWordsToSource(shifted, context, "original");
  assert.equal(anchored[0].start, 60.5);
  assert.equal(anchored[0].sourceStart, 560.5);
});

test("reflow automático sigue secuencias anidadas como las creadas al pasar a 9x16", () => {
  const context = {
    activeSequenceId: "vertical",
    sequences: [
      {
        id: "original", projectItemId: "seq-original", name: "Original", duration: 100,
        clips: [{ trackType: "video", trackIndex: 0, start: 0, end: 100, inPoint: 0, outPoint: 100, mediaPath: "C:/media/a.mp4", projectItemId: "media-a" }]
      },
      {
        id: "corte", projectItemId: "seq-corte", name: "Corte", duration: 10,
        clips: [{ trackType: "video", trackIndex: 0, start: 0, end: 10, inPoint: 60, outPoint: 70, mediaPath: "C:/media/a.mp4", projectItemId: "media-a" }]
      },
      {
        id: "vertical", projectItemId: "seq-vertical", name: "Vertical", duration: 10,
        clips: [{ trackType: "video", trackIndex: 0, start: 0, end: 10, inPoint: 0, outPoint: 10, mediaPath: "", projectItemId: "seq-corte" }]
      }
    ]
  };
  const mapped = transcript.mapWordsToSequence([
    { text: "antes", start: 2, end: 2.2 },
    { text: "elegido", start: 65, end: 65.3 }
  ], context, "original");

  assert.deepEqual(mapped.words.map((word) => word.text), ["elegido"]);
  assert.equal(mapped.words[0].start, 5);
  assert.ok(Math.abs(mapped.words[0].end - 5.3) < 0.000001);
});

test("reflow ignora el Start Time visible de una secuencia anidada", () => {
  const context = {
    activeSequenceId: "vertical",
    sequences: [
      {
        id: "original", projectItemId: "seq-original", name: "Original", duration: 100,
        zeroPointSeconds: 3600,
        clips: [{ trackType: "video", trackIndex: 0, start: 0, end: 100, inPoint: 0, outPoint: 100, mediaPath: "C:/media/a.mp4", projectItemId: "media-a" }]
      },
      {
        id: "vertical", projectItemId: "seq-vertical", name: "Vertical", duration: 10,
        clips: [{ trackType: "video", trackIndex: 0, start: 0, end: 10, inPoint: 3660, outPoint: 3670, mediaPath: "", projectItemId: "seq-original" }]
      }
    ]
  };
  const mapped = transcript.mapWordsToSequence([
    { text: "antes", start: 2, end: 2.2 },
    { text: "correcto", start: 65, end: 65.3 }
  ], context, "original");

  assert.deepEqual(mapped.words.map((word) => word.text), ["correcto"]);
  assert.equal(mapped.words[0].start, 5);
  assert.ok(Math.abs(mapped.words[0].end - 5.3) < 0.000001);
});

test("reflow conserva in-out locales aunque la secuencia tenga Start Time", () => {
  const context = {
    activeSequenceId: "vertical",
    sequences: [
      {
        id: "original", projectItemId: "seq-original", name: "Original", duration: 100,
        zeroPointSeconds: 3600,
        clips: [{ trackType: "video", trackIndex: 0, start: 0, end: 100, inPoint: 0, outPoint: 100, mediaPath: "C:/media/a.mp4", projectItemId: "media-a" }]
      },
      {
        id: "vertical", projectItemId: "seq-vertical", name: "Vertical", duration: 10,
        clips: [{ trackType: "video", trackIndex: 0, start: 0, end: 10, inPoint: 60, outPoint: 70, mediaPath: "", projectItemId: "seq-original" }]
      }
    ]
  };
  const mapped = transcript.mapWordsToSequence([
    { text: "correcto", start: 65, end: 65.3 }
  ], context, "original");

  assert.deepEqual(mapped.words.map((word) => word.text), ["correcto"]);
  assert.equal(mapped.words[0].start, 5);
});

test("los speakers reciben nombres por orden y fuerzan captions separados", () => {
  const words = transcript.labelSpeakers([
    { text: "Hola", start: 0, end: 0.3, speaker: "A" },
    { text: "Nico.", start: 0.3, end: 0.7, speaker: "A" },
    { text: "Buenas", start: 0.8, end: 1.1, speaker: "B" }
  ], ["Conductor", "Invitado"]);
  const captions = transcript.captionize(words, { wordsPerLine: 6, lines: 2 });
  assert.equal(captions.length, 2);
  assert.equal(captions[0].text, "Hola Nico.");
  assert.equal(captions[0].speakerLabel, "Conductor");
  assert.equal(captions[1].text, "Buenas");
  assert.equal(captions[1].speakerLabel, "Invitado");
});

test("sin nombres usa Speaker 1, Speaker 2", () => {
  const words = transcript.labelSpeakers([
    { text: "Uno", start: 0, end: 0.2, speaker: 0 },
    { text: "Dos", start: 0.3, end: 0.5, speaker: 1 }
  ], []);
  assert.deepEqual(words.map((word) => word.speakerLabel), ["Speaker 1", "Speaker 2"]);
});

test("bloquea una corrida cuando el proveedor procesó menos audio", () => {
  assert.throws(() => transcript.validateTranscriptCompleteness({
    providerMetadata: { audioDuration: 149 },
    words: [{ text: "cortado", start: 148, end: 149 }]
  }, { duration: 2952 }), /No se guardaron archivos/);
});

test("bloquea una corrida vacía y acepta una duración completa", () => {
  assert.throws(() => transcript.validateTranscriptCompleteness({ words: [] }, { duration: 90 }), /no devolvió palabras/i);
  const validation = transcript.validateTranscriptCompleteness({
    providerMetadata: { audioDuration: 90 },
    words: [{ text: "final", start: 88, end: 89 }]
  }, { duration: 90 });
  assert.equal(validation.complete, true);
  assert.equal(validation.providerAudioDuration, 90);
});

test("quita puntuación visible después de usarla para segmentar", () => {
  const captions = transcript.captionize([
    { text: "Hola,", start: 0, end: 0.4 }, { text: "¿cómo", start: 0.4, end: 0.8 },
    { text: "estás?", start: 0.8, end: 1.2 }, { text: "Bien.", start: 1.3, end: 1.7 }
  ], { wordsPerLine: 6, lines: 2, removePunctuation: true });
  assert.doesNotMatch(captions.map((caption) => caption.text).join(" "), /[,.?¿]/);
  assert.equal(captions.flatMap((caption) => caption.words).some((item) => /[,.?¿]/.test(item.text)), true);
});

test("deriva finales de oración de puntuación sin pisar límites del proveedor", () => {
  const words = transcript.normalizeWords([
    { text: "Hola.", start: 0, end: 0.3 },
    { text: "Sí", start: 0.4, end: 0.6, sentenceEnd: true, boundarySource: "provider-eos" }
  ]);
  assert.equal(words[0].sentenceEnd, true);
  assert.equal(words[0].boundarySource, "derived-punctuation");
  assert.equal(words[1].boundarySource, "provider-eos");
});

test("protege respuestas cortas, corrige signos españoles y normaliza millones", () => {
  const protectedWords = transcript.prepareWords([
    { text: "¿Venís?", start: 0, end: 0.5, speaker: "A" },
    { text: "Sí.", start: 0.6, end: 0.9, speaker: "B" }
  ], { language: "es", cleanBackchannels: true });
  assert.equal(protectedWords[1].protectedAnswer, true);
  assert.equal(protectedWords[1].removedByCleanup, false);
  const question = transcript.normalizeSpanishOpeningMarks([
    { text: "Como", start: 0, end: 0.2 }, { text: "estas?", start: 0.2, end: 0.5 }
  ], "es");
  assert.equal(question[0].text, "¿Como");
  const amount = transcript.normalizeSpanishNumbers([{ text: "15000000", start: 0, end: 0.5 }], "es");
  assert.equal(amount[0].text, "15 millones");
});

test("quitar puntuación conserva contracciones y posesivos ingleses", () => {
  assert.equal(transcript.visibleCaptionText("I'm here, don't worry. John’s ready!", true), "I'm here don't worry John’s ready");
  assert.equal(transcript.visibleCaptionText("The students’ work, ’cause it matters.", true), "The students’ work ’cause it matters");
  assert.equal(transcript.visibleCaptionText('“Hello,” she said.', true), "Hello she said");
});

test("protege nombres generales entre captions y líneas sin perder palabras", () => {
  ["Gianni Infantino", "María González", "John Smith", "María de la Cruz", "Ludwig van Beethoven"].forEach((name) => {
    const words = ("hablamos sobre " + name + " durante esta entrevista extensa").split(" ").map((text, i) => ({ text, start: i * 0.2, end: i * 0.2 + 0.18 }));
    const captions = transcript.captionize(words, { wordsPerLine: 3, lines: 2, maxCharsPerLine: 22 });
    assert.ok(captions.some((c) => c.text.includes(name)));
    assert.equal(captions.flatMap((c) => c.words).length, words.length);
  });
  const tiny = transcript.captionize([{text: "María", start: 0, end: 0.2}, {text: "González", start: 0.2, end: 0.4}], {wordsPerLine: 1, lines: 1, maxCharsPerLine: 12});
  assert.equal(tiny[0].text, "María González");
});

test("no protege como nombre una mayúscula inicial ni cruza voces", () => {
  const words = [{text: "Entonces", start: 0, end: 0.2}, {text: "María", start: 0.2, end: 0.4, speaker: "A"}, {text: "González", start: 0.4, end: 0.6, speaker: "B"}];
  const captions = transcript.captionize(words, {wordsPerLine: 6, lines: 2});
  assert.equal(captions.flatMap((c) => c.words).some((w) => w.captionEntityId), false);
});

test("reconsidera el punto antes de un entonces aislado sin cruzar el corte siguiente", () => {
  const words = "van a saber bien cómo se hace un trabajo. Entonces esa ejecución".split(" ").map((text, i) => ({text, start: i * 0.2, end: i * 0.2 + 0.15}));
  const captions = transcript.captionize(words, {wordsPerLine: 6, lines: 2, hardBoundaries: [1.98]});
  assert.ok(captions.some((c) => /trabajo\. Entonces/.test(c.text.replace(/\n/g, " "))));
  assert.ok(captions.every((c) => !(c.start < 1.98 && c.end > 1.98)));
});

test("OUT gana aire sólo en silencio libre al FPS real", () => {
  [24, 25, 30, 29.97].forEach((fps) => {
    const words = [{text: "Terminó.", start: 0, end: 1}, {text: "Seguimos.", start: 1.8, end: 2.5}];
    const captions = transcript.captionize(words, {wordsPerLine: 6, lines: 2, frameRate: fps, sequenceEnd: 3});
    assert.ok(captions[0].end > 1);
    assert.ok(captions[0].end <= 1 + 8 / fps);
    assert.equal(captions[0].words[0].end, 1);
    const cut = transcript.captionize(words, {wordsPerLine: 6, lines: 2, frameRate: fps, hardBoundaries: [1.1], sequenceEnd: 3});
    assert.equal(cut[0].end, 1);
    const continuous = transcript.captionize([{text: "Primero.",start:0,end:1},{text:"Después.",start:1,end:2}], {wordsPerLine:6,lines:2,frameRate:fps,sequenceEnd:2});
    assert.equal(continuous[0].end, 1);
  });
});

test("un grupo de jump cuts no fragmenta una misma frase del mismo archivo", () => {
  const words = Array.from({ length: 8 }, (_, index) => ({
    text: "p" + index, start: index * 0.5, end: index * 0.5 + 0.4,
    speaker: "A", sourceKey: "media:entrevista.mp4"
  }));
  const captions = transcript.captionize(words, {
    wordsPerLine: 10, lines: 1, hardBoundaries: [0.45, 0.95, 1.45]
  });
  assert.equal(captions.length, 1);
  assert.equal(captions[0].segmentation.crossedJumpCutBoundaries.length, 3);
});
