/**
 * Holds the current take: a sequence of chord events captured during
 * Record. Exit/Redo just discards this instantly; nothing is analysed
 * until Submit.
 */
export class Recorder {
  constructor() {
    this.events = [];
    this.recording = false;
  }

  start() {
    this.events = [];
    this.recording = true;
  }

  /** @param {{notes:number[], velocities:number[], startedAt:number, endedAt:number}} chordEvent */
  addChordEvent(chordEvent) {
    if (!this.recording) return;
    this.events.push(chordEvent);
  }

  discard() {
    this.events = [];
    this.recording = false;
  }

  submit() {
    this.recording = false;
    return this.events;
  }

  hasEnoughToSubmit() {
    return this.events.length >= 2;
  }
}
