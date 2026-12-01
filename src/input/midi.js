/**
 * Wraps the Web MIDI API. Groups note-on/off into "chord events": a chord
 * starts the moment the first key goes down after everything was released,
 * and ends the moment the last key of that group comes back up.
 */
export class MidiInput {
  constructor({ onHeldNotesChange, onChordEvent, onDevicesChange } = {}) {
    this.onHeldNotesChange = onHeldNotesChange || (() => {});
    this.onChordEvent = onChordEvent || (() => {});
    this.onDevicesChange = onDevicesChange || (() => {});
    this.held = new Map(); // note -> { velocity, timestamp }
    this.currentGroupNotes = new Map(); // note -> { velocity, timestamp } for the whole chord span
    this.groupStartedAt = null;
    this.midiAccess = null;
  }

  async init() {
    if (!navigator.requestMIDIAccess) {
      throw new Error('Web MIDI is not supported in this browser.');
    }
    this.midiAccess = await navigator.requestMIDIAccess();
    this._attachInputs();
    this.midiAccess.onstatechange = () => {
      this._attachInputs();
      this.onDevicesChange(this.listDevices());
    };
    this.onDevicesChange(this.listDevices());
    return this.listDevices();
  }

  listDevices() {
    if (!this.midiAccess) return [];
    return [...this.midiAccess.inputs.values()].map((i) => ({ id: i.id, name: i.name }));
  }

  _attachInputs() {
    if (!this.midiAccess) return;
    for (const input of this.midiAccess.inputs.values()) {
      input.onmidimessage = (msg) => this._handleMessage(msg);
    }
  }

  _handleMessage(msg) {
    const [status, note, velocity] = msg.data;
    const command = status & 0xf0;
    const now = performance.now();

    if (command === 0x90 && velocity > 0) {
      this._noteOn(note, velocity, now);
    } else if (command === 0x80 || (command === 0x90 && velocity === 0)) {
      this._noteOff(note, now);
    }
  }

  _noteOn(note, velocity, now) {
    if (this.held.size === 0) {
      this.groupStartedAt = now;
      this.currentGroupNotes = new Map();
    }
    this.held.set(note, { velocity, timestamp: now });
    this.currentGroupNotes.set(note, { velocity, timestamp: now });
    this.onHeldNotesChange([...this.held.keys()]);
  }

  _noteOff(note, now) {
    this.held.delete(note);
    this.onHeldNotesChange([...this.held.keys()]);
    if (this.held.size === 0 && this.currentGroupNotes.size > 0) {
      const notes = [...this.currentGroupNotes.keys()];
      const velocities = [...this.currentGroupNotes.values()].map((v) => v.velocity);
      const timestamps = [...this.currentGroupNotes.values()].map((v) => v.timestamp);
      this.onChordEvent({
        notes,
        velocities,
        startedAt: this.groupStartedAt,
        endedAt: now,
        spreadMs: Math.max(...timestamps) - Math.min(...timestamps),
      });
      this.currentGroupNotes = new Map();
      this.groupStartedAt = null;
    }
  }
}
