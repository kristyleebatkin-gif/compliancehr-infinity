import React from 'react';
import { Link } from 'react-router-dom';

export default function WorkspaceShortcuts({ allowed, favourites, recent, className = '' }) {
  return (
    <div className={`flex flex-wrap items-center gap-2 text-sm ${className}`}>
      <span className="font-bold">Favourites</span>
      {favourites.length ? favourites.map((key) => allowed.find((item) => item.key === key)).filter(Boolean).map((item) => <Link key={item.key} to={item.path} className="min-w-0 max-w-full break-words rounded-md border border-current/20 px-3 py-2 font-semibold hover:underline focus-visible:outline focus-visible:outline-2">{item.label}</Link>) : <span>Use Find a module to save shortcuts.</span>}
      {!!recent.length && <><span className="ml-2 font-bold">Recent</span>{recent.map((key) => allowed.find((item) => item.key === key)).filter(Boolean).map((item) => <Link key={item.key} to={item.path} className="min-w-0 max-w-full break-words rounded-md px-3 py-2 opacity-90 hover:underline focus-visible:outline focus-visible:outline-2">{item.label}</Link>)}</>}
    </div>
  );
}