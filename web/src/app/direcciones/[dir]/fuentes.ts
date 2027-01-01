import { Anton, Roboto_Serif } from "next/font/google";

export const anton = Anton({ subsets: ["latin"], weight: "400", display: "swap", variable: "--f-anton", preload: false });
export const serifa = Roboto_Serif({ subsets: ["latin"], axes: ["wdth"], display: "swap", variable: "--f-serifa", preload: false });
