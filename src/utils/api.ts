// Re-export everything from modular services
export * from "./services/movies";
export * from "./services/tv";
export * from "./services/search";
export * from "./services/media";
export * from "./services/tmdb";
export * from "./services/genres";
export * from "./services/stream-providers";
export * from "./services/videos";
export * from "./services/credits";
export * from "./services/reviews";
export * from "./services/validate";
export * from "./services/trending";
export * from "./config/constants";

// Re-export types
// `movie.ts` redeclares `CrewMember` with the same shape as `tmdb.ts`; exporting
// both through a star re-export is a compile error, so export the movie type
// explicitly and let the tmdb one keep the name.
export * from "./types/tmdb";
export type { MovieDetails } from "./types/movie";
export * from "./types/tv";
