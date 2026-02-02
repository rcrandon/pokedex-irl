# Pokedex IRL - Implementation Plan

## Overview
A real-world Pokedex app that:
- Takes photos of animals via camera
- Identifies the species using AI vision
- Generates Pokedex-style entries from encyclopedia data
- Reads entries aloud in the classic Pokedex voice
- Tracks which animals you've "caught" (photographed)
- Shows regional completion based on local fauna

## Phase 1: Voice Clone
- [ ] Find Season 1 Pokedex voice samples (anime clips)
- [ ] Extract clean audio samples
- [ ] Clone voice on ElevenLabs
- [ ] Test TTS output

## Phase 2: Entry Style RAG
- [ ] Scrape Bulbapedia for Pokedex entry examples
- [ ] Analyze entry structure and style
- [ ] Create style guide document
- [ ] Build entry generation prompts

## Phase 3: App Development (React Native + Expo)
- [ ] Initialize Expo project
- [ ] Camera integration
- [ ] Location services
- [ ] Animal identification API (Google Vision / custom)
- [ ] Entry generation (Claude API)
- [ ] TTS playback (ElevenLabs)
- [ ] Local storage for collected entries
- [ ] Regional fauna database
- [ ] UI/UX (Pokedex style)

## Phase 4: Build & Deploy
- [ ] Configure for Android
- [ ] Build APK
- [ ] Test on device

## Technical Stack
- **Framework**: React Native with Expo
- **Vision API**: Google Cloud Vision or Gemini
- **LLM**: Claude API for entry generation
- **TTS**: ElevenLabs with cloned Pokedex voice
- **Data**: Encyclopedia Britannica API / Wikipedia API
- **Storage**: AsyncStorage / SQLite
- **Location**: expo-location
- **Camera**: expo-camera

## Voice Reference
The Season 1 Pokedex voice is robotic, slightly feminine, monotone but informative.
Key characteristics:
- Flat, computerized delivery
- Precise pronunciation
- Brief pauses between facts
- No emotion, pure data delivery
