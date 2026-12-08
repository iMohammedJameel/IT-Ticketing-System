variable "github_repo" {
  type    = string
  default = "iMohammedJameel/IT-Ticketing-System"
}

variable "mongodb_uri" {
  description = "Atlas/DocumentDB connection string for prod (apply-time only, never in a file)"
  type        = string
  default     = ""
}
