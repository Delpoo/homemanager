import { createElement, render } from 'preact/compat';
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'preact/hooks';
import htm from 'htm';

/** The approved mockup is written with React + htm. The app runs that same code on Preact
 * (React's API, a fraction of the size) so screens are carried over as they are, with
 * their buttons, dropdowns and small settings, instead of being redrawn. */

export const html: (strings: TemplateStringsArray, ...values: unknown[]) => any = htm.bind(createElement); // eslint-disable-line @typescript-eslint/no-explicit-any
export { render, useEffect, useLayoutEffect, useMemo, useRef, useState };
export { T, LANG, cx, fmt19 } from './lang.js';
