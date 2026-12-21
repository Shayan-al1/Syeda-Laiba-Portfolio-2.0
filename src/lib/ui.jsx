import { createContext, useContext } from 'react';
/** const { openPiece } = useUI(); openPiece('petal') opens the tech-pack dialog for an ITEMS id */
export const UI = createContext({ openPiece: () => {}, ready: false });
export const useUI = () => useContext(UI);
