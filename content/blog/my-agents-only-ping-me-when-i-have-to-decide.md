---
# written by linkedin-write blog-draft.py
title: "My agents only ping me when I have to decide"
publishDate: 2026-12-08T00:58:52Z
author: Ciprian Rarau
excerpt: "When my agents were posting everything, there was so much coming my way that I stopped reading. One of them, the agent that watches our CI, sent me a report of 14,000 characters. I couldn't read it."
image: /images/diagrams/my-agents-only-ping-me-when-i-have-to-decide-diagram-c19afde2.png
category: Building
tags: []
substack: false
draft: true
---

When my agents were posting everything, there was so much coming my way that I stopped reading. One of them, the agent that watches our CI, sent me a report of 14,000 characters. I couldn't read it.

My attention is limited. So the agentic system I'm building has to be fully aligned with me, and that means an agent only pings me when I have to take a decision. The rest I read when I want to.

## I started them one by one

I reached a conclusion: everything I'm doing these days is to align my agents with myself. That's why I started them one by one, and I keep on adding them. I started the first one in March. Today I have more than 150 of them, subagents, schedulers and listeners, and every day I'm working on them.

## Three ways an agent starts

Some I start myself. I'm in a Claude Code conversation, building something with my son Luca, and other agents run from that conversation. Before anything is pushed, one reviews the code and another checks the tests. When a screen changes, an agent goes through TourCockpit.com in a real browser, the way our customers would. When we change the API, another agent checks that the errors still make sense to Faro, our assistant that does everything the screens do.

Some run on schedule. Every five minutes, one looks at the logs of our products. Another watches our CI. Once a week, one writes the product update.

Some start on an event. An error shows up in production, an agent picks it up, looks at the code and the logs, and opens a pull request with the fix.

They all seem similar, but one is triggered by me, one by time, and the other one by events.

```mermaid
flowchart TB
    me["Me, in a Claude Code<br/>conversation"]
    time["A schedule<br/>every 5 min, weekly"]
    event["An event<br/>an error in production"]
    work["The agents work<br/>review, test, fix, open a PR"]
    ask{"Do I have to<br/>take a decision?"}
    quiet["Nothing comes to me<br/>the work is in the PR"]
    ping["One short post in Discord<br/>I continue the conversation"]

    me -->|"1. I start it"| work
    time -->|"1. it wakes up"| work
    event -->|"1. it triggers"| work
    work -->|"2. done"| ask
    ask -->|"3. no"| quiet
    ask -->|"3. yes"| ping
```

![Diagram 1](/images/diagrams/my-agents-only-ping-me-when-i-have-to-decide-diagram-c19afde2.png?v=3b1e4e6c)

## I can continue any conversation

I have Discord, and I can continue any conversation. Every agent has its own channel. When an agent needs me, it posts there, and the post ends with the command to resume that session. I run it, the agent has all its context, I answer, and it keeps going.

## Trust has to be earned

The way I work, I give fewer permissions at the start, and the agents need to earn my trust.

If an agent does nothing wrong, I give it more freedom. On 1 December I let the agents merge a fix on their own, when the fix comes with a test that fails without it and has passed review. Before that, every one of those fixes waited for me.

If it does something it shouldn't, I go in and tweak it.

## Every mistake becomes a rule

Every agent I run became useful only once I wrote down how I work. When one gets something wrong, I add the rule it was missing, and I don't have to worry about it again.

After that 14,000 character report, every agent got the same rule: one short message that says what you need from me, and the details in a thread or in the pull request. Two weeks later I added the next one: if nothing is needed from me, post nothing.

Every rule has the date and what happened. One day four agents asked me for the same fix, and it was already merged. Another time an agent posted a message I didn't understand at all. Both became rules, so the next agent doesn't do it again.

## The work compounds

That's what I realized: the work compounds, and they become more and more like me.
