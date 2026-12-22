package signals

import (
	_ "embed"
	"encoding/json"
	"strings"
	"sync"
)

//go:embed sources.json
var sourcesJSON []byte

type SectionConfig struct {
	ID          string `json:"id"`
	Title       string `json:"title"`
	ShortTitle  string `json:"shortTitle"`
	Description string `json:"description"`
	Path        string `json:"path"`
	HasArticles bool   `json:"hasArticles"`
	HasRSS      bool   `json:"hasRss"`
}

type FeedDef struct {
	RSSHubPath string `json:"rsshubPath,omitempty"`
	FeedURL    string `json:"feedUrl,omitempty"`
}

type Source struct {
	ID                   string    `json:"id"`
	Name                 string    `json:"name"`
	Code                 string    `json:"code"`
	ShortName            string    `json:"shortName"`
	Description          string    `json:"description"`
	Section              string    `json:"section"`
	ItemLimit            int       `json:"itemLimit"`
	RSSHubPath           string    `json:"rsshubPath,omitempty"`
	FeedURL              string    `json:"feedUrl,omitempty"`
	Feeds                []FeedDef `json:"feeds,omitempty"`
	IsArticle            bool      `json:"isArticle"`
	CronSchedule         string    `json:"cronSchedule,omitempty"`
	CronJobName          string    `json:"cronJobName,omitempty"`
	TitleFromFirstStrong bool      `json:"titleFromFirstStrong,omitempty"`
	URLFromFirstAnchor   bool      `json:"urlFromFirstAnchor,omitempty"`
	SkillMetadata        bool      `json:"skillMetadata,omitempty"`
	ResolvedDefaultFeeds []string  `json:"resolvedDefaultFeeds,omitempty"`
}

type registryData struct {
	Sections []SectionConfig `json:"sections"`
	Sources  []Source        `json:"sources"`
}

var (
	loadOnce     sync.Once
	sectionsList []SectionConfig
	sourcesList  []Source
	byID         map[string]Source
	sectionByID  map[string]SectionConfig
)

func load() {
	loadOnce.Do(func() {
		var reg registryData
		if err := json.Unmarshal(sourcesJSON, &reg); err != nil {
			panic("signals: invalid embedded sources.json: " + err.Error())
		}
		sectionsList = reg.Sections
		sourcesList = reg.Sources
		byID = make(map[string]Source, len(sourcesList))
		for _, s := range sourcesList {
			byID[s.ID] = s
		}
		sectionByID = make(map[string]SectionConfig, len(sectionsList))
		for _, sec := range sectionsList {
			sectionByID[sec.ID] = sec
		}
	})
}

func Sections() []SectionConfig {
	load()
	return sectionsList
}

func Sources() []Source {
	load()
	return sourcesList
}

func FindSource(id string) (Source, bool) {
	load()
	s, ok := byID[id]
	return s, ok
}

func FindSection(id string) (SectionConfig, bool) {
	load()
	s, ok := sectionByID[id]
	return s, ok
}

func SourcesBySection(section string) []Source {
	load()
	out := make([]Source, 0, 16)
	for _, s := range sourcesList {
		if s.Section == section {
			out = append(out, s)
		}
	}
	return out
}

func ArticleSources() []Source {
	load()
	out := make([]Source, 0, len(sourcesList))
	for _, s := range sourcesList {
		if s.IsArticle {
			out = append(out, s)
		}
	}
	return out
}

func ResolveFeedURLs(s Source, rsshubBaseURL string) []string {
	base := strings.TrimRight(rsshubBaseURL, "/")
	if base == "" {
		base = "https://rss.ljhboard.cn"
	}
	if len(s.Feeds) > 0 {
		out := make([]string, 0, len(s.Feeds))
		for _, f := range s.Feeds {
			if f.FeedURL != "" {
				out = append(out, f.FeedURL)
			} else if f.RSSHubPath != "" {
				out = append(out, base+f.RSSHubPath)
			}
		}
		return out
	}
	if s.FeedURL != "" {
		return []string{s.FeedURL}
	}
	if s.RSSHubPath != "" {
		return []string{base + s.RSSHubPath}
	}
	return s.ResolvedDefaultFeeds
}

func CanIndexArticleSource(sourceID string) bool {
	return sourceID != "chinanews" && sourceID != "thepaper"
}
