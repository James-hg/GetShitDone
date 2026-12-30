import { createContext, useContext } from "react";
import type { components } from "@/api/schema";

export type Offer = components["schemas"]["Undo"] & {
  // What happened, such as "Java lecture was deleted."
  message: string;
};

// The signed-in frame holds the latest offer, so that it stays while moving
// between pages and goes with the frame.
export const OfferUndo = createContext<(offer: Offer) => void>(() => {});

export const useOfferUndo = () => useContext(OfferUndo);
