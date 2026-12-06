// Original scores for the assignment Arcade synthesizer. Each melody lists
// MIDI pitches at the matching beat positions, with one row per bar.
import {characterMusic as fighterMusic} from '/arcade-player/music-themes.js';

const scores = {
  'jurassic-park': {
    title:'Fern Valley', bpm:94, studyBpm:68, ticks:16,
    instruments:['brass','round','pad'], study:'flute', swing:0,
    beats:[0,3,8,12],melody:[[62,69,72,71],[67,74,72,69],[65,72,77,76],[69,67,64,62]],
    chords:[[38,57,65],[43,59,62],[41,57,60],[45,55,64]],
    bass:[0,8],comp:[0,10],drum:{tom:[0,6,12]}
  },
  scientists: {
    title:'Small Discoveries', bpm:104, studyBpm:72, ticks:16,
    instruments:['marimba','picked','piano'], study:'bell', swing:0,
    beats:[0,4,7,10,14],melody:[[60,64,67,72,71],[62,65,69,74,72],[64,67,71,76,74],[67,65,62,64,60]],
    chords:[[48,55,64],[50,57,65],[52,59,67],[43,55,62]],
    bass:[0,8],comp:[4,12],drum:{hat:[2,10]}
  },
  shrek: {
    // A loping jig in two groups of three eighth notes.
    title:'Through the Reeds', bpm:108, studyBpm:76, ticks:12,
    instruments:['flute','picked','pluck'], study:'pluck', swing:0,
    beats:[0,2,4,6,8,10],
    melody:[[74,78,81,83,81,78], [79,78,76,74,71,73],
            [74,76,78,81,79,76], [73,76,81,78,76,74]],
    chords:[[50,57,66],[43,59,62],[47,54,62],[45,57,64]],
    bass:[0,6], comp:[2,8], drum:{tom:[0,6],hat:[4,10]}
  },
  'paths-of-wisdom': {
    // Wide-spaced bell calls with breathing room between phrases.
    title:'Along the Quiet Path', bpm:70, studyBpm:58, ticks:16,
    instruments:['bell','sub','pad'], study:'flute', swing:0,
    beats:[0,6,12],
    melody:[[69,74,76],[72,67,69],[65,69,74],[67,64,62]],
    chords:[[38,57,65],[36,55,64],[41,60,69],[43,57,62]],
    bass:[0], comp:[0], drum:{}
  },
  'festivals-of-light': {
    // Two mallet phrases answer each other over syncopated drums.
    title:'Lantern Parade', bpm:116, studyBpm:80, ticks:16,
    instruments:['marimba','round','pluck'], study:'marimba', swing:.08,
    beats:[0,3,6,8,10,14],
    melody:[[72,76,79,81,79,76],[74,77,81,84,81,77],
            [79,83,86,83,81,79],[76,74,72,67,71,72]],
    chords:[[48,60,64],[50,60,65],[43,59,65],[48,55,64]],
    bass:[0,6,12], comp:[3,10], drum:{kick:[0,10],tom:[6,14],hat:[2,8,12]}
  },
  barbie: {
    // Bright piano and clipped guitar chords with a skipping bass line.
    title:'Dream in Colour', bpm:112, studyBpm:82, ticks:16,
    instruments:['piano','picked','guitar'], study:'bell', swing:.05,
    beats:[0,2,5,8,12,14],
    melody:[[76,78,81,80,76,73],[78,76,73,71,73,76],
            [78,81,83,81,78,76],[73,71,69,73,76,81]],
    chords:[[45,61,68],[42,57,64],[50,57,66],[52,59,68]],
    bass:[0,5,8,14], comp:[2,6,10,14], drum:{kick:[0,8],snare:[4,12],hat:[2,6,10,14]}
  },
  kpop: {
    // A minor-key dance hook with synth stabs and a four-on-the-floor kick.
    title:'Neon Relay', bpm:132, studyBpm:88, ticks:16,
    instruments:['fm','synth','brass'], study:'piano', swing:0,
    beats:[0,3,4,7,10,12,15],
    melody:[[75,75,70,73,75,78,77],[73,73,70,68,70,73,75],
            [78,78,75,77,80,82,80],[77,77,73,70,68,70,75]],
    chords:[[39,58,66],[35,54,63],[42,58,65],[37,56,65]],
    bass:[0,3,7,10,14], comp:[2,9,12], drum:{kick:[0,4,8,12],snare:[4,12],hat:[2,6,10,14,15]}
  }
};

function arrange(id, score) {
  const {ticks, beats, chords, melody, instruments} = score;
  const sequence = Array.from({length:ticks * chords.length * 2}, () => ({notes:[],drums:[]}));
  for (let bar = 0; bar < chords.length * 2; bar++) {
    const phrase = bar % chords.length;
    const [bass, third, fifth] = chords[phrase];
    const note = (tick, midi, instrument, duration, velocity, part) => {
      sequence[bar * ticks + tick].notes.push({midi,instrument,duration,velocity,part});
    };
    beats.forEach((tick, i) => {
      const pitch = melody[phrase][i];
      const gap = (beats[i + 1] ?? ticks) - tick;
      // The second refrain answers the first an octave above on its last note.
      const lift = bar >= chords.length && i === beats.length - 1 ? 12 : 0;
      note(tick, pitch + lift, instruments[0], gap * .86, i === 0 ? .12 : .09, 'lead');
    });
    score.bass.forEach((tick, i) => {
      const duration = (score.bass[i + 1] ?? ticks) - tick;
      note(tick, bass + (i % 3 === 2 ? 7 : 0), instruments[1], duration * .8, .135, 'bass');
    });
    for (const tick of score.comp) {
      const duration = score.comp.length === 1 ? ticks * .9 : 2.1;
      for (const pitch of [bass + 12, third, fifth]) note(tick, pitch, instruments[2], duration, .032, 'chord');
    }
    for (const [instrument, pattern] of Object.entries(score.drum)) {
      const velocity = {kick:.22, snare:.083, hat:.032, tom:.095}[instrument];
      for (const tick of pattern) sequence[bar * ticks + tick].drums.push({instrument,velocity});
    }
  }
  return {id,style:score.title,arenaBpm:score.bpm,pianoBpm:score.studyBpm,swing:score.swing,
    meter:ticks / 4,ticksPerBar:ticks,studyInstrument:score.study,sequence};
}

export function characterMusic(id) {
  if (!Object.hasOwn(scores, id)) return fighterMusic(id);
  return arrange(id, scores[id]);
}
