/**
 * Pressing a control's button (`homemanager/remotes/press`). The adapter builds the message and hands it to a
 * transport; the only transport written here records it and sends nothing.
 */
import { AdapterError } from './connection.js';

export interface PressMessage {
  type: 'homemanager/remotes/press';
  control_id: string;
  button_id: string;
}
/** The server answers `sent`; a dry run never does. */
export interface PressAnswer {
  result: 'sent' | 'dry-run';
  via?: 'rf' | 'ir' | 'ha';
  emitter?: string | null;
}
export interface PressTransport {
  press(message: PressMessage): Promise<PressAnswer>;
}

/** A control's whole id: `ir:lamp` and `rf:lamp` are two controls, so an id without its kind names neither. */
const WHOLE_ID = /^(rf|ir|hm):[a-z0-9][a-z0-9_-]{0,63}$/;

export function pressMessage(controlId: string, buttonId: string): PressMessage {
  if (!WHOLE_ID.test(controlId)) throw new AdapterError('control_not_found', `not a whole control id: ${controlId}`);
  if (!buttonId) throw new AdapterError('button_not_found', 'no button');
  return { type: 'homemanager/remotes/press', control_id: controlId, button_id: buttonId };
}

export interface DryRun extends PressTransport {
  /** Every message pressed so far, in order. */
  readonly messages: readonly PressMessage[];
}

/** Records each message and sends nothing. */
export function dryRun(): DryRun {
  const messages: PressMessage[] = [];
  return {
    messages,
    press: async message => {
      messages.push(message);
      return { result: 'dry-run' };
    },
  };
}
