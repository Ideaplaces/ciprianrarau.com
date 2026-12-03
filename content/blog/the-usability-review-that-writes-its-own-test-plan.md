---
title: "The Usability Review That Writes Its Own Test Plan"
author: Ciprian Rarau
publishDate: 2026-12-02T23:58:00Z
category: Building
excerpt: "Nobody opens TourCockpit to check if it's usable. The product watches what customers click, keeps a made-up company that can walk every path, shoots it every morning and grades only what moved. I get a picture when there's a decision to take."
image: /images/diagrams/the-usability-review-that-writes-its-own-test-plan-diagram-9a9616ab.png
substack: true
tags:
  - ai-agents
  - usability
  - testing
  - product-analytics
  - automation
sites: [ideaplaces, tourcockpit]
draft: false
metadata:
  featured: true
  showAuthor: true
  showDate: true
  showReadingTime: true
  showTags: true
---

A usability review is a picture of the product on the day somebody took it. They open the product,
walk the paths they think matter, look at every screen on a phone and on a desktop, write down
what's hard. It happens once, before the launch, and the product keeps moving while the picture
stays where it is. Six months later the screens the review looked at don't exist anymore, and the
ones people use all day were never in it.

We build [TourCockpit](https://tourcockpit.com) with a lot of agents and not much of our own time,
so somebody looking at it once was never going to work. I wanted a review that runs every morning,
on the paths customers walk, on data that's the same every time, and that comes to me only when
there's a decision to take. This is what it looks like when it has one:

![The report page: a screenshot of the real screen, a red rectangle on the control, one sentence beside it](/images/blog/usability-review-writes-its-own-test-plan/report-page.jpg)

A screenshot of the real product, a red rectangle on the control, one sentence. Most mornings the
page says "Nothing needs you" and I don't open it.

## Every click is a vote

The first thing I changed is who decides which screens get reviewed. It used to be whoever wrote
the test plan, so it was a guess. Now the customers decide, without knowing it.

Every screen in the product has a name, and every button, link and field has its own, the same
name the end to end tests already use to find it. The analytics send that name with every click.
A test in the pipeline scans the source and fails the build when a control has no name, so a new
feature can't ship unnamed. What leaves the browser is the name of the control, the screen and the
kind of user. No text, no values.

Once a week, a script with no AI in it reads 28 days of those clicks and ranks the paths people
walk, by role: a screen, the controls they touched on it, the next screen. For each path it
records whether the review already covers it, and it keeps two lists: the walked paths with no
journey, and the journeys where nobody goes.

The 17 journeys I had written by hand covered 6.9 percent of what the office managers do. The
most walked thing in the whole product is moving the board from one day to the next, and no
review had ever looked at it. The dashboard I was proud of was on the list of things nobody walks.

## A company that doesn't exist

The review never runs on a customer's data. It runs on a tour company in Madeira that we made up:
nine hotels, two operator desks, a week of bookings, every name invented and checked on the web so
it doesn't land on a real business.

That company is seeded once, at a frozen moment in time, into a template database whose name is a
hash of everything the seed is made from. Every capture starts from a fresh copy of that template,
so the ids and the dates are the same from one run to the next, and the template is rebuilt only
when one of its inputs changes. The clock is frozen too. The product thinks it's 10 June 2026 at
07:30, every morning.

Every Tuesday, if the ranked list has a walked path that no journey covers, an agent takes the
most walked one, writes the journey that drives it (a few
lines naming the controls by the same names the analytics sent), proves it captures identical
frames twice, and opens a pull request that merges itself. The first time it ran it picked the
operator picker in the add booking sheet, the biggest gap after the date navigation.

## Same commit, same pixels

The capture is a script and a browser. It builds the product for production, serves it under the
frozen clock, signs in as the made-up company's office, and walks every journey at phone, tablet
and desktop width. Every frame waits for the font, the network and the assistant's bar before it
is taken. Animations are off.

Two captures of the same commit have to match pixel for pixel. Getting there meant going after
every source of noise one by one: a fallback font that drew before the real one, a toast that
landed after the shot, a version poll that raced the frame. Each one was a few pixels. Together
they meant the comparison had to let thousands of pixels through, more than a whole button. Now
it lets 16 through.

Every morning the capture diffs its frames against the frames last graded, per journey. A journey whose pixels didn't move keeps its grade
and nobody opens it, so a commit that moved no pixel doesn't start a session at all.

## The judge only reads what moved

For what moved, an agent runs twice a day, only if the capture left it something. It reads one
bundle: the frames that changed, and for each one the help page that screen is documented by. The
agent's first question is whether the frame shows what its own help page says the screen is for.
Then whether a person could run the day on it at that width. Then the questions I care about
most: is any outcome offered by two controls, does every primary button say what it does in the
customer's words, is there a title with nothing under it.

Each grade stores a hash of the help page it was written against. Rewrite a help sentence and the
grade goes stale on its own, even if no pixel moved, and the next morning it gets graded again.
The agent also carries what it must not flag. When a form offers more fields than its help page
names, the help page is behind, so that becomes a note for the agent that maintains the help
center, and the screen keeps its grade.

The grades go straight to the development branch, no pull request. It's a measurement, so there's
nothing for me to review in it. A typical run opens its frames, writes its verdicts and finishes
in under ten minutes, for about two dollars.

## What reaches me

A required check in the pipeline reads the grades on every pull request. One screen graded as
blocked and merges lock until a fix lands, the same way a failing test would lock them.

The page you saw at the top shows what needs a decision: the frame, the rectangle, the sentence.
The capture records the position of every named control on every frame, and the reviewer only
writes which control it means, so the rectangle is always on the real button. Pass, keep and
polish never appear there. If nothing is warned or blocked, "Nothing needs you".

A message in the team channel goes out only when a screen is blocked or the reviewer isn't sure,
and the first line is what I have to do. Otherwise nothing is posted.

```mermaid
flowchart TB
  subgraph W["Watch"]
    U["Customers using the product"] -->|"every click, named"| M["Ranked paths, by role"]
    M -->|"the biggest gap, weekly"| A["Agent writes the missing journey"]
  end
  subgraph S["Stage and shoot, no AI"]
    A --> J["Journeys"]
    D["Made-up company, frozen clock"] --> C["Capture at three widths"]
    J --> C
    C -->|"pixel diff"| F["Frames that moved"]
  end
  subgraph G["Judge"]
    F -->|"against the help page"| R["Review agent"]
    R --> X["Merge gate"]
    R --> P["A picture, when a decision exists"]
  end
```

![Diagram 1](/images/diagrams/the-usability-review-that-writes-its-own-test-plan-diagram-9a9616ab.png?v=3b1e4e6c)

## The business as a system

I keep saying that I'm replacing almost everything in a business with code, that I'm making the
business be a system. This is one piece of it.

Most of this loop is plain scripts, because reading events or driving a browser or comparing two
images needs no judgment. Where judgment is needed there's an agent, with a budget and a precheck
in front of it so it never runs for nothing, and it's asked only when something changed. That's
why I spent the time on the deterministic screenshots. Without them the agent would be looking
at the same screens every day and billing me for it.

The usability review used to be something I did when I had time. Now I don't do it, and it
happens every day.
