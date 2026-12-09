declare module '*.woff2' {
  const url: string;
  export default url;
}
// The interface is untyped JavaScript; React only passes through to it.
declare module 'react';
declare module 'react-dom';
declare module 'react-dom/client';
