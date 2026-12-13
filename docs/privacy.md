---
title: EU Tenders — privacy policy
---
# Privacy policy — EU Tenders for Jira

Last updated: 12 December 2026. Applies to the EU Tenders Forge app published by Arvtek.

**Summary: EU Tenders does not collect personal data. Everything it stores stays in Atlassian's Forge hosted storage
on your site. The only thing that leaves Atlassian is the search you run (CPV codes, keywords, countries, a date) and
the publication numbers of the notices you open, sent to the public TED Search API.**

## What the app stores
In Forge hosted storage (operated by Atlassian, inside your site's data partition):
- the search profile you save for a project (CPV codes, keywords, buyer countries, minimum days left, the daily-watch
  options) and the date it was saved;
- the project's latest search results (up to 50 public notices) and the publication numbers already seen by the
  daily watch;
- a cache of public TED data: search results for 30 minutes, notice details for 12 hours.

It stores no names, email addresses, account IDs or other personal data. Jira issues it creates are ordinary Jira
issues in your project, created as the user who clicked (or as the app for the daily watch).

## What leaves Atlassian
To search, the app sends a query built from your profile (CPV codes, keywords, buyer countries and a deadline date) to
the [TED Search API](https://docs.ted.europa.eu/api/latest/index.html) (`api.ted.europa.eu`), run by the Publications
Office of the European Union. To brief a notice it sends that notice's publication number. No Jira content, user
identifiers or credentials are sent. The Publications Office's handling of these requests is governed by its own
[legal notice and privacy statement](https://ted.europa.eu/en/legal-notice).

## What we receive
Nothing. Arvtek runs no server for this app and has no access to your data, other than the usage metrics and logs
Atlassian's Forge platform shows to app developers.

## Retention and deletion
Data is kept while the app is installed. When you uninstall the app, Forge hosted storage retains it for 28 days and
then deletes it (Atlassian's Forge storage policy). To delete saved data earlier, uninstall the app.

## Changes and contact
Changes to this policy are published on this page and in the
[source repository](https://github.com/ArvtekEarn/eu-tenders-jira). Questions:
[open an issue](https://github.com/ArvtekEarn/eu-tenders-jira/issues).
