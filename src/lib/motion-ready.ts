import { createContext, useContext } from "react";

// True once layout and drag have loaded; a shared-layout element keyed on it remounts once and gains its layout node.
export const MotionLayoutReady = createContext(false);

export const useMotionLayoutReady = () => useContext(MotionLayoutReady);
