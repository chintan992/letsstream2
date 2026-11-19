import { Media, Genre, Company } from "../types";

export interface Creator {
  id: number;
  credit_id?: string;
  name: string;
  gender?: number;
  profile_path?: string | null;
  department?: string;
  job?: string;
}

export interface TVDetails extends Omit<Media, "name" | "first_air_date"> {
  name: string; // Make name required for TV shows
  first_air_date: string; // Make first_air_date required for TV shows
  episode_run_time: number[];
  genres: Genre[];
  status: string;
  tagline: string;
  number_of_episodes: number;
  number_of_seasons: number;
  seasons: Array<{
    id: number;
    name: string;
    overview: string;
    poster_path: string | null;
    season_number: number;
    episode_count: number;
  }>;
  production_companies: Company[];
  certification: string;
  logo_path: string | null;
  // Present on the TMDB payload but not populated by `getTVDetails`, which
  // fetches creators and ratings through separate endpoints.
  created_by?: Creator[];
  origin_country?: string[];
  vote_count?: number;
}
