{{/* Common chart helpers */}}
{{- define "itds.name" -}}
{{- default .Chart.Name .Values.nameOverride | trunc 63 | trimSuffix "-" -}}
{{- end -}}

{{- define "itds.fullname" -}}
{{- if .Values.fullnameOverride -}}
{{- .Values.fullnameOverride | trunc 63 | trimSuffix "-" -}}
{{- else -}}
{{- printf "%s-%s" .Release.Name (include "itds.name" .) | trunc 63 | trimSuffix "-" -}}
{{- end -}}
{{- end -}}

{{- define "itds.chart" -}}
{{- printf "%s-%s" .Chart.Name .Chart.Version | replace "+" "_" | trunc 63 | trimSuffix "-" -}}
{{- end -}}

{{- define "itds.labels" -}}
helm.sh/chart: {{ include "itds.chart" . }}
{{ include "itds.selectorLabels" . }}
app.kubernetes.io/version: {{ .Chart.AppVersion | quote }}
app.kubernetes.io/managed-by: {{ .Release.Service }}
{{- end -}}

{{- define "itds.selectorLabels" -}}
app.kubernetes.io/name: {{ include "itds.name" . }}
app.kubernetes.io/instance: {{ .Release.Name }}
{{- end -}}

{{/*
  Component helpers — pass an explicit dict with Values/Chart/Release keys (see any template) so templates can
  produce it-ticketing-backend / it-ticketing-frontend / it-ticketing-mongodb
  names and component-scoped labels.
*/}}
{{- define "itds.componentName" -}}
{{- printf "%s-%s" (include "itds.fullname" .) .component | trunc 63 | trimSuffix "-" -}}
{{- end -}}

{{- define "itds.componentLabels" -}}
helm.sh/chart: {{ include "itds.chart" . }}
{{ include "itds.componentSelectorLabels" . }}
app.kubernetes.io/version: {{ .Chart.AppVersion | quote }}
app.kubernetes.io/managed-by: {{ .Release.Service }}
{{- end -}}

{{- define "itds.componentSelectorLabels" -}}
app.kubernetes.io/name: {{ include "itds.name" . }}
app.kubernetes.io/instance: {{ .Release.Name }}
app.kubernetes.io/component: {{ .component }}
{{- end -}}

{{- define "itds.serviceAccountName" -}}
{{- if .Values.backend.serviceAccount.create -}}
{{- default (include "itds.fullname" .) .Values.backend.serviceAccount.name -}}
{{- else -}}
{{- default "default" .Values.backend.serviceAccount.name -}}
{{- end -}}
{{- end -}}

{{/* Fully-qualified image reference (global.imageRegistry prefix support) */}}
{{- define "itds.image" -}}
{{- $registry := .registry | default .Values.global.imageRegistry -}}
{{- if $registry -}}
{{- printf "%s/%s:%s" $registry .repository (.tag | default .appVersion) -}}
{{- else -}}
{{- printf "%s:%s" .repository (.tag | default .appVersion) -}}
{{- end -}}
{{- end -}}

{{/*
  MongoDB URI (used only when NOT referencing an external secret):
  explicit values URI, else the in-cluster MongoDB service.
*/}}
{{- define "itds.mongodbUri" -}}
{{- if .Values.backend.mongodb.uri -}}
{{- .Values.backend.mongodb.uri -}}
{{- else -}}
{{- printf "mongodb://%s-mongodb:27017/it-ticketing" (include "itds.fullname" .) -}}
{{- end -}}
{{- end -}}

{{/*
  CLIENT_URL — public URL used in outbound emails. Resolution order:
  explicit values → ingress host (https when TLS) → localhost fallback.
*/}}
{{- define "itds.clientUrl" -}}
{{- if .Values.backend.env.clientUrl -}}
{{- .Values.backend.env.clientUrl -}}
{{- else if .Values.ingress.enabled -}}
{{- if .Values.ingress.tls.enabled -}}
{{- printf "https://%s" .Values.ingress.host -}}
{{- else -}}
{{- printf "http://%s" .Values.ingress.host -}}
{{- end -}}
{{- else -}}
{{- printf "http://localhost:%s" .Values.backend.env.port -}}
{{- end -}}
{{- end -}}
