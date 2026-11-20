import axios from "axios";
import { tmdb } from "./tmdb";
import { Media, Episode } from "../types";
import { TVDetails } from "../types/tv";
import {
  TMDBTVResult,
  TMDBTVDetailsResult,
  TMDBImagesResponse,
  TMDBKeyword,
  TMDBNetwork,
  TMDBContentRating,
  TMDBEpisodeDetails,
  CastMember,
} from "../types/tmdb";
import { formatMediaResult } from "./media";
import { TMDB } from "../config/constants";

export async function getPopularTVShows(page = 1): Promise<Media[]> {
  const response = await tmdb.get<{ results: TMDBTVResult[] }>("/tv/popular", {
    params: { page },
  });
  return response.data.results.map(formatMediaResult);
}

export async function getTopRatedTVShows(page = 1): Promise<Media[]> {
  const response = await tmdb.get<{ results: TMDBTVResult[] }>(
    "/tv/top_rated",
    {
      params: { page },
    }
  );
  return response.data.results.map(formatMediaResult);
}

export async function getTrendingTVShows(
  timeWindow: "day" | "week" = "week",
  page = 1
): Promise<Media[]> {
  const response = await tmdb.get<{ results: TMDBTVResult[] }>(
    `/trending/tv/${timeWindow}`,
    {
      params: { page },
    }
  );
  return response.data.results.map(formatMediaResult);
}

export async function getTVEpisode(
  id: number,
  season: number,
  episode: number
): Promise<Episode> {
  const response = await tmdb.get<TVEpisodeResult>(
    `/tv/${id}/season/${season}/episode/${episode}`
  );
  return {
    id: response.data.id,
    name: response.data.name,
    overview: response.data.overview,
    episode_number: response.data.episode_number,
    season_number: response.data.season_number,
    still_path: response.data.still_path,
    air_date: response.data.air_date,
    vote_average: response.data.vote_average,
  };
}

// Get TV show recommendations
export async function getTVRecommendations(id: number): Promise<Media[]> {
  try {
    const response = await tmdb.get<{ results: TMDBTVResult[] }>(
      `/tv/${id}/recommendations`
    );
    return response.data.results.map(item =>
      formatMediaResult({ ...item, media_type: "tv" })
    );
  } catch (error) {
    console.error("Error fetching TV recommendations:", error);
    return [];
  }
}

interface TVEpisodeResult {
  id: number;
  name: string;
  overview: string;
  episode_number: number;
  season_number: number;
  still_path: string | null;
  air_date: string;
  vote_average: number;
}

// Get TV show details
export async function getTVDetails(id: number): Promise<TVDetails | null> {
  try {
    const detailsPromise = tmdb.get<TMDBTVDetailsResult>(
      `/tv/${id}?append_to_response=content_ratings`
    );
    const imagesPromise = tmdb
      .get<TMDBImagesResponse>(`/tv/${id}/images`)
      .then(response => response.data)
      .catch(error => {
        if (axios.isAxiosError(error) && error.response?.status === 404) {
          return {
            backdrops: [],
            posters: [],
            logos: [],
          };
        }
        throw error;
      });

    const [detailsResponse, imagesData] = await Promise.all([
      detailsPromise,
      imagesPromise,
    ]);

    const detailsData = detailsResponse.data;

    let certification = "";
    if (detailsData.content_ratings && detailsData.content_ratings.results) {
      const usRating = detailsData.content_ratings?.results.find(
        country => country.iso_3166_1 === "US"
      );
      if (usRating) {
        certification = usRating.rating || "";
      }
    }

    let bestLogo = null;
    if (imagesData.logos && imagesData.logos.length > 0) {
      const englishLogos = imagesData.logos.filter(
        logo => logo.iso_639_1 === "en"
      );
      if (englishLogos.length > 0) {
        bestLogo = englishLogos.reduce((prev, current) =>
          prev.vote_average > current.vote_average ? prev : current
        );
      }
    }

    // Ensure all required properties are present, and fall back to sensible defaults when needed
    const formattedData = formatMediaResult({
      ...detailsData,
      media_type: "tv",
    });

    return {
      ...formattedData,
      name: formattedData.name || detailsData.name || "Unknown TV Show",
      first_air_date:
        formattedData.first_air_date || detailsData.first_air_date || "",
      episode_run_time: detailsData.episode_run_time || [],
      genres: detailsData.genres || [],
      status: detailsData.status || "",
      tagline: detailsData.tagline || "",
      number_of_episodes: detailsData.number_of_episodes || 0,
      number_of_seasons: detailsData.number_of_seasons || 0,
      seasons: detailsData.seasons || [],
      production_companies: detailsData.production_companies || [],
      certification: certification,
      logo_path: bestLogo ? bestLogo.file_path : null,
    };
  } catch (error) {
    // 404 = no such show; anything else is a real failure the page should
    // surface as retryable rather than as "TV show not found".
    if (axios.isAxiosError(error) && error.response?.status === 404) {
      return null;
    }
    console.error(`Error fetching TV details for id ${id}:`, error);
    throw error;
  }
}

// Get TV show creators
export async function getTVShowCreators(id: number): Promise<CastMember[]> {
  try {
    const response = await tmdb.get<{ created_by: CastMember[] }>(`/tv/${id}`);
    return response.data.created_by || [];
  } catch (error) {
    console.error(`Error fetching creators for TV show ${id}:`, error);
    return [];
  }
}

// Get TV show images
export async function getTVShowImages(id: number): Promise<TMDBImagesResponse> {
  try {
    const response = await tmdb.get<TMDBImagesResponse>(`/tv/${id}/images`);
    return response.data;
  } catch (error) {
    console.error(`Error fetching images for TV show ${id}:`, error);
    return { backdrops: [], posters: [], logos: [] };
  }
}

// Get TV show keywords
export async function getTVShowKeywords(id: number): Promise<TMDBKeyword[]> {
  try {
    const response = await tmdb.get<{ results: TMDBKeyword[] }>(
      `/tv/${id}/keywords`
    );
    return response.data.results || [];
  } catch (error) {
    console.error(`Error fetching keywords for TV show ${id}:`, error);
    return [];
  }
}

// Get TV show networks
export async function getTVShowNetworks(id: number): Promise<TMDBNetwork[]> {
  try {
    const response = await tmdb.get<{ networks: TMDBNetwork[] }>(`/tv/${id}`);
    return response.data.networks || [];
  } catch (error) {
    console.error(`Error fetching networks for TV show ${id}:`, error);
    return [];
  }
}

// Get TV show content ratings
export async function getTVShowContentRatings(
  id: number
): Promise<TMDBContentRating[]> {
  try {
    const response = await tmdb.get<{ results: TMDBContentRating[] }>(
      `/tv/${id}/content_ratings`
    );
    return response.data.results || [];
  } catch (error) {
    console.error(`Error fetching content ratings for TV show ${id}:`, error);
    return [];
  }
}

// Get TV show season details
export async function getSeasonDetails(
  id: number,
  seasonNumber: number
): Promise<Episode[]> {
  try {
    const response = await tmdb.get<{ episodes: Episode[] }>(
      `/tv/${id}/season/${seasonNumber}`
    );
    return response.data.episodes;
  } catch (error) {
    console.error(
      `Error fetching season ${seasonNumber} for TV show ${id}:`,
      error
    );
    return [];
  }
}

// Get episode details with guest stars
export async function getTVEpisodeWithGuests(
  id: number,
  seasonNumber: number,
  episodeNumber: number
): Promise<TMDBEpisodeDetails | null> {
  try {
    const response = await tmdb.get<TMDBEpisodeDetails>(
      `/tv/${id}/season/${seasonNumber}/episode/${episodeNumber}?append_to_response=credits`
    );
    return response.data;
  } catch (error) {
    console.error(
      `Error fetching episode with guests for TV ${id}, S${seasonNumber}, E${episodeNumber}:`,
      error
    );
    return null;
  }
}
