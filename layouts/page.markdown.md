# {{ .Title }}

{{ site.Title }} · {{ .PublishDate.Format "2006-01-02" }} · [网页原文]({{ (.OutputFormats.Get "HTML").Permalink }})

{{ partial "license.md" . | strings.TrimSpace }}

---

{{ $body := .RawContent -}}
{{ $body = replaceRE "(?s)<video [^>]*>\\s*<source src=\"/videos/([^\"]+)\"[^>]*>.*?</video>" "[演示视频（MP4）](/videos/$1)" $body -}}
{{ $body = replaceRE `(?m)^\{\{< notice "tip" >\}\}$` "**提示**\n" $body -}}
{{ $body = replaceRE `(?m)^\{\{< /notice >\}\}$` "" $body -}}
{{ $body = replaceRE `\]\(/([^/])` (printf "](%s${1}" site.BaseURL) $body -}}
{{ strings.TrimSpace $body }}
