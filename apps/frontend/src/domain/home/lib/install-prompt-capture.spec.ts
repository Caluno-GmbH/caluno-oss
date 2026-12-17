import { describe, expect, it } from 'bun:test';
import {
  CAPTURE_INSTALL_PROMPT_SCRIPT,
  INSTALL_PROMPT_ATTRIBUTE,
} from './install-prompt-capture';

describe('CAPTURE_INSTALL_PROMPT_SCRIPT', () => {
  it('only captures on pages that render the install marker', () => {
    expect(CAPTURE_INSTALL_PROMPT_SCRIPT).toContain(
      `[${INSTALL_PROMPT_ATTRIBUTE}]`,
    );
  });

  it('checks for the marker before suppressing the browser install UI', () => {
    const markerCheck = CAPTURE_INSTALL_PROMPT_SCRIPT.indexOf('querySelector');
    const preventDefault =
      CAPTURE_INSTALL_PROMPT_SCRIPT.indexOf('preventDefault');

    expect(markerCheck).toBeGreaterThan(-1);
    expect(preventDefault).toBeGreaterThan(markerCheck);
  });
});
