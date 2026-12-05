const paths = {
  image:"M3 4h18v16H3zM4 18l6-7 4 4 2-2 4 5M16 8h.01",
  arrow:"M4 12h15m-6-6 6 6-6 6", diagonal:"M5 19 19 5M7 5h12v12",
  scan:"M8 3H4v4m12-4h4v4M4 17v4h4m12-4v4h-4M7 12h10",
  lock:"M7 10V8a5 5 0 0 1 10 0v2m-12 0h14v10H5zM12 14v3",
  message:"M4 4h16v12H9l-5 4zM8 8h8m-8 4h5", link:"m10 14 4-4m-6 3-2 2a3 3 0 0 0 4 4l4-4a3 3 0 0 0 0-4m2 0 2-2a3 3 0 0 0-4-4l-4 4a3 3 0 0 0 0 4",
  mail:"M3 5h18v14H3zM3 6l9 7 9-7", layers:"m3 8 9-5 9 5-9 5zM3 12l9 5 9-5m-18 5 9 5 9-5",
  shield:"M12 3 4 6v5c0 5 4 8 8 10 4-2 8-5 8-10V6zM8.5 11.5l2.5 2.5 4.5-5",
  life:"M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0zM16 12a4 4 0 1 1-8 0 4 4 0 0 1 8 0zM5.6 5.6l3.5 3.5m5.8 5.8 3.5 3.5m-3.5-9.3 3.5-3.5m-12.8 12.8 3.5-3.5",
  close:"m6 6 12 12m0-12L6 18", play:"m8 4 12 8-12 8z",pause:"M8 5v14m8-14v14",
  drop:"m6 9 6 6 6-6", download:"M12 3v12m-5-5 5 5 5-5M4 16v4h16v-4",
  reset:"M4 10a8 8 0 1 1 1 7M4 4v6h6", file:"M6 3h9l4 4v14H6zM14 3v5h5M9 12h7m-7 4h5",
  spark:"m12 3 2.2 6.8L21 12l-6.8 2.2L12 21l-2.2-6.8L3 12l6.8-2.2z",
  fingerprint:"M4 14c-1-9 10-14 15-6m-12 9c2-3-1-9 5-10 5 0 6 4 5 8m-7 5c3-4 1-7 2-9 2-2 3 1 2 5m0 4 2-2",
  check:"m4 12 5 5L20 6"
};
export type IconName=keyof typeof paths;
export function Icon({name,size=19}:{name:IconName;size?:number}) {
  return <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round"><path d={paths[name]}/></svg>;
}
export function Brand() {
  return <span className="brand"><img src="/art/mark.svg" width="36" height="40" alt=""/><span>TrustZero<span className="by">by PRIMEX</span></span></span>;
}
