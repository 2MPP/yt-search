declare function ytSearch(options: ytSearch.VideoMetadataOptions): Promise<ytSearch.VideoMetadataResult>;
declare function ytSearch(options: ytSearch.PlaylistMetadataOptions): Promise<ytSearch.PlaylistMetadataResult>;
declare function ytSearch(query: string | ytSearch.Options): Promise<ytSearch.SearchResult>;
declare function ytSearch(options: ytSearch.VideoMetadataOptions, callback: ytSearch.Callback<ytSearch.VideoMetadataResult>): void;
declare function ytSearch(options: ytSearch.PlaylistMetadataOptions, callback: ytSearch.Callback<ytSearch.PlaylistMetadataResult>): void;
declare function ytSearch(query: string | ytSearch.Options, callback: ytSearch.Callback<ytSearch.SearchResult>): void;

declare namespace ytSearch {
  const search: typeof ytSearch;

  type Callback<Result> = (...args:
    | [error: null, result: Result]
    | [error: Error | string, result: Result | undefined]
  ) => void;

  interface RequestOptions {
    hl?: string;
    gl?: string;
    userAgent?: string;
    MAX_RETRY_ATTEMPTS?: number;
    RETRY_INTERVAL?: number;
  }

  interface BaseOptions extends RequestOptions {
    pageStart?: number | string;
    pageEnd?: number | string;
    pages?: number | string;
    category?: string;
    sp?: string;
  }

  interface OptionsWithQuery extends BaseOptions {
    query: string;
    search?: string;
  }

  interface OptionsWithSearch extends BaseOptions {
    search: string;
    query?: string;
  }

  type Options = OptionsWithQuery | OptionsWithSearch;

  interface VideoMetadataOptions extends RequestOptions {
    videoId: string;
  }

  interface PlaylistMetadataOptions extends RequestOptions {
    listId: string;
  }

  interface Author {
    name: string | undefined;
    url: string;
  }

  interface Duration {
    seconds: number;
    /** `0` denotes a missing duration. */
    timestamp: string | 0;
    toString(): string;
  }

  interface MediaDetails {
    title: string;
    url: string;
    image: string | undefined;
    thumbnail: string | undefined;
    author: Author;
  }

  interface VideoDetails extends MediaDetails {
    videoId: string;
    description: string;
    seconds: number;
    timestamp: Duration["timestamp"];
    duration: Duration;
    views: number;
  }

  interface VideoSearchResult extends VideoDetails {
    type: "video";
    ago: string | undefined;
  }

  interface LiveSearchResultBase extends MediaDetails {
    type: "live";
    videoId: string | undefined;
    description: string;
    watching: number;
  }

  interface UpcomingLiveSearchResult extends LiveSearchResultBase {
    status: "UPCOMING";
    startTime: number;
    startDate: string;
  }

  interface LiveLiveSearchResult extends LiveSearchResultBase {
    status: "LIVE";
  }

  type LiveSearchResult = UpcomingLiveSearchResult | LiveLiveSearchResult;

  interface PlaylistSearchResult extends MediaDetails {
    type: "list";
    listId: string;
    videoCount: number | string | undefined;
  }

  interface ChannelSearchResult {
    type: "channel";
    id: string;
    title: string;
    name: string | undefined;
    url: string;
    baseUrl: string;
    about: string;
    verified: boolean;
    image: string | undefined;
    thumbnail: string | undefined;
    videoCount: number;
    videoCountLabel: string;
    subCount: number | undefined;
    subCountLabel: string | undefined;
  }

  type SearchItem = VideoSearchResult | LiveSearchResult | PlaylistSearchResult | ChannelSearchResult;

  interface SearchResult {
    all: SearchItem[];
    videos: VideoSearchResult[];
    live: LiveSearchResult[];
    playlists: PlaylistSearchResult[];
    lists: PlaylistSearchResult[];
    accounts: ChannelSearchResult[];
    channels: ChannelSearchResult[];
  }

  interface VideoMetadataResult extends VideoDetails {
    ago: string;
    genre: string;
    uploadDate: string;
    image: string;
    thumbnail: string;
  }

  interface PlaylistItem {
    title: string;
    videoId: string | undefined;
    listId: string;
    thumbnail: string | undefined;
    duration: Duration;
    author: Author;
  }

  interface PlaylistMetadataResult {
    title: string | undefined;
    listId: string;
    url: string;
    size: number;
    views: number;
    date: string;
    image: string | undefined;
    thumbnail: string | undefined;
    videos: PlaylistItem[];
    alertInfo: string;
    author: Author;
  }
}

export = ytSearch;
