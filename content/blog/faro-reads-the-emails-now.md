---
# written by linkedin-write blog-draft.py
title: "Faro reads the emails now"
publishDate: 2026-12-08T14:47:07Z
author: Ciprian Rarau
excerpt: "TourCockpit has been in production for two and a half months. Kalitravel in Fuerteventura uses it daily, and more than $200,000 worth of tickets have gone through it so far."
image: /images/diagrams/faro-reads-the-emails-now-diagram-1f462fb0.png
category: Building
tags: []
substack: false
draft: true
---

TourCockpit has been in production for two and a half months. Kalitravel in Fuerteventura uses it daily, and more than $200,000 worth of tickets have gone through it so far.

Faro is the intelligence inside TourCockpit, the next frontier for us. A request can come to it from a person over text, over voice, from ChatGPT or from Claude, and Faro handles it. And it's in production right now processing emails. That's the most surprising sticky thing for me.

## The emails

Kalitravel works with tour operators, the resellers who sell Kalitravel's tickets. A lot of the bookings come by email, and those emails are quite sophisticated.

Bookings get added, removed or updated. There can be multiple bookings in one email, or cancellations. Sometimes there's an XLS file attached. Sometimes we have to go into the tour operator's website to get the details.

## Faro shadows the office

Faro learns from the users how they process. It shadows the office staff. An email comes in, the person in the office handles it the way they always have, and Faro learns from what they did.

Once it understands how the emails of one tour operator are handled and it has confidence, Faro tries to do it itself.

```mermaid
flowchart TB
    A["1. A tour operator<br/>sends an email"] --> B{"2. Does Faro have confidence<br/>for this tour operator?"}
    B -->|"Not yet"| C["3. The office processes it<br/>the way they always do"]
    C --> D["4. Faro shadows them<br/>and learns how they process it"]
    D -->|"Next email"| A
    B -->|"Yes"| E["5. Faro processes<br/>this tour operator's emails"]
```

![Diagram 1](/images/diagrams/faro-reads-the-emails-now-diagram-1f462fb0.png?v=3b1e4e6c)

Right now Faro is processing the emails of two tour operators. The other ones are in learning.

I'm enjoying so much building this with Luca, my son. TourCockpit went from first commit to a customer running on it in four months.
