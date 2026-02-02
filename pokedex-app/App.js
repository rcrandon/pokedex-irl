import React, { useState, useEffect, useRef } from 'react';
import {
  StyleSheet,
  Text,
  View,
  TouchableOpacity,
  Image,
  ScrollView,
  Modal,
  ActivityIndicator,
  Alert,
} from 'react-native';
import { Camera, CameraView } from 'expo-camera';
import * as Location from 'expo-location';
import * as ImagePicker from 'expo-image-picker';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Audio } from 'expo-av';

// Configuration - Replace with your actual API keys
const CONFIG = {
  GEMINI_API_KEY: 'YOUR_GEMINI_API_KEY', // For animal identification
  ELEVENLABS_API_KEY: 'YOUR_ELEVENLABS_API_KEY',
  ELEVENLABS_VOICE_ID: 'YOUR_POKEDEX_VOICE_ID', // Clone the Pokedex voice
};

export default function App() {
  const [hasPermission, setHasPermission] = useState(null);
  const [location, setLocation] = useState(null);
  const [regionData, setRegionData] = useState(null);
  const [pokedex, setPokedex] = useState([]);
  const [currentEntry, setCurrentEntry] = useState(null);
  const [isLoading, setIsLoading] = useState(false);
  const [showPokedex, setShowPokedex] = useState(false);
  const [showCamera, setShowCamera] = useState(false);
  const cameraRef = useRef(null);

  useEffect(() => {
    (async () => {
      // Request camera permission
      const { status: cameraStatus } = await Camera.requestCameraPermissionsAsync();
      
      // Request location permission
      const { status: locationStatus } = await Location.requestForegroundPermissionsAsync();
      
      setHasPermission(cameraStatus === 'granted' && locationStatus === 'granted');
      
      if (locationStatus === 'granted') {
        const loc = await Location.getCurrentPositionAsync({});
        setLocation(loc);
        await fetchRegionData(loc.coords.latitude, loc.coords.longitude);
      }
      
      // Load saved pokedex
      await loadPokedex();
    })();
  }, []);

  const loadPokedex = async () => {
    try {
      const saved = await AsyncStorage.getItem('pokedex');
      if (saved) {
        setPokedex(JSON.parse(saved));
      }
    } catch (e) {
      console.error('Failed to load pokedex:', e);
    }
  };

  const savePokedex = async (newPokedex) => {
    try {
      await AsyncStorage.setItem('pokedex', JSON.stringify(newPokedex));
      setPokedex(newPokedex);
    } catch (e) {
      console.error('Failed to save pokedex:', e);
    }
  };

  const fetchRegionData = async (lat, lon) => {
    // For now, use a placeholder. In production, query a wildlife database API
    // based on the geographic region (e.g., iNaturalist API, GBIF, etc.)
    try {
      // Placeholder regional data - in production, fetch from wildlife API
      const region = {
        name: 'Mid-Atlantic Region',
        totalSpecies: 847, // Example: mammals, birds, reptiles, amphibians in Maryland
        categories: {
          mammals: 93,
          birds: 432,
          reptiles: 68,
          amphibians: 47,
          fish: 207,
        }
      };
      setRegionData(region);
    } catch (e) {
      console.error('Failed to fetch region data:', e);
    }
  };

  const takePicture = async () => {
    if (cameraRef.current) {
      setIsLoading(true);
      try {
        const photo = await cameraRef.current.takePictureAsync({ base64: true });
        setShowCamera(false);
        await identifyAnimal(photo.base64);
      } catch (e) {
        console.error('Failed to take picture:', e);
        Alert.alert('Error', 'Failed to take picture');
      }
      setIsLoading(false);
    }
  };

  const pickImage = async () => {
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      base64: true,
      quality: 0.8,
    });

    if (!result.canceled && result.assets[0].base64) {
      setIsLoading(true);
      await identifyAnimal(result.assets[0].base64);
      setIsLoading(false);
    }
  };

  const identifyAnimal = async (base64Image) => {
    try {
      // Use Gemini Vision API to identify the animal
      const response = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${CONFIG.GEMINI_API_KEY}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            contents: [{
              parts: [
                { text: `Identify this animal. Return ONLY a JSON object with these exact fields:
{
  "species": "Common name",
  "scientificName": "Latin name",
  "category": "Type (e.g., Mammal, Bird, Reptile, Amphibian, Fish, Insect)",
  "confidence": 0.0 to 1.0,
  "heightMeters": average adult height/length in meters,
  "weightKg": average adult weight in kg,
  "facts": ["fact1", "fact2", "fact3"]
}
If no animal is detected, return {"error": "No animal detected"}` },
                { inlineData: { mimeType: 'image/jpeg', data: base64Image } }
              ]
            }]
          })
        }
      );

      const data = await response.json();
      const text = data.candidates?.[0]?.content?.parts?.[0]?.text || '';
      
      // Parse JSON from response
      const jsonMatch = text.match(/\{[\s\S]*\}/);
      if (jsonMatch) {
        const animalData = JSON.parse(jsonMatch[0]);
        
        if (animalData.error) {
          Alert.alert('Not Found', animalData.error);
          return;
        }

        // Generate Pokedex-style entry
        const entry = await generatePokedexEntry(animalData);
        setCurrentEntry(entry);
        
        // Play the entry audio
        await playEntry(entry.entryText);
        
        // Save to pokedex if new
        const exists = pokedex.find(p => p.scientificName === entry.scientificName);
        if (!exists) {
          const newPokedex = [...pokedex, { ...entry, caughtAt: new Date().toISOString() }];
          await savePokedex(newPokedex);
        }
      }
    } catch (e) {
      console.error('Identification failed:', e);
      Alert.alert('Error', 'Failed to identify animal');
    }
  };

  const generatePokedexEntry = async (animalData) => {
    // Generate a Pokedex-style entry using the animal facts
    const heightFt = (animalData.heightMeters * 3.28084).toFixed(1);
    const weightLbs = (animalData.weightKg * 2.20462).toFixed(1);
    
    // Create entry text in Pokedex style
    const facts = animalData.facts || [];
    let entryText = facts.slice(0, 2).join(' ');
    
    // Ensure it sounds like a Pokedex entry
    if (entryText.length < 20) {
      entryText = `A ${animalData.category.toLowerCase()} species. ${entryText}`;
    }

    return {
      id: Date.now(),
      species: animalData.species,
      scientificName: animalData.scientificName,
      category: `${animalData.category} Animal`,
      height: `${heightFt} ft (${animalData.heightMeters.toFixed(2)} m)`,
      weight: `${weightLbs} lbs (${animalData.weightKg.toFixed(1)} kg)`,
      entryText: entryText,
    };
  };

  const playEntry = async (text) => {
    try {
      // Use ElevenLabs TTS with the cloned Pokedex voice
      const response = await fetch(
        `https://api.elevenlabs.io/v1/text-to-speech/${CONFIG.ELEVENLABS_VOICE_ID}`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'xi-api-key': CONFIG.ELEVENLABS_API_KEY,
          },
          body: JSON.stringify({
            text: text,
            model_id: 'eleven_monolingual_v1',
            voice_settings: {
              stability: 0.75,
              similarity_boost: 0.75,
            }
          })
        }
      );

      if (response.ok) {
        const audioBlob = await response.blob();
        // In React Native, we'd need to save this and play it
        // For now, this is a placeholder for the audio playback logic
        console.log('Audio generated successfully');
      }
    } catch (e) {
      console.error('TTS failed:', e);
    }
  };

  if (hasPermission === null) {
    return <View style={styles.container}><Text>Requesting permissions...</Text></View>;
  }

  if (hasPermission === false) {
    return <View style={styles.container}><Text>No access to camera or location</Text></View>;
  }

  return (
    <View style={styles.container}>
      {/* Header */}
      <View style={styles.header}>
        <Text style={styles.title}>POKÉDEX</Text>
        <Text style={styles.subtitle}>Real World Edition</Text>
      </View>

      {/* Region Info */}
      {regionData && (
        <View style={styles.regionInfo}>
          <Text style={styles.regionName}>{regionData.name}</Text>
          <Text style={styles.progress}>
            {pokedex.length} / {regionData.totalSpecies} Species Documented
          </Text>
        </View>
      )}

      {/* Main Actions */}
      <View style={styles.actions}>
        <TouchableOpacity style={styles.button} onPress={() => setShowCamera(true)}>
          <Text style={styles.buttonText}>📷 SCAN</Text>
        </TouchableOpacity>
        
        <TouchableOpacity style={styles.button} onPress={pickImage}>
          <Text style={styles.buttonText}>🖼️ GALLERY</Text>
        </TouchableOpacity>
        
        <TouchableOpacity style={styles.button} onPress={() => setShowPokedex(true)}>
          <Text style={styles.buttonText}>📖 POKÉDEX</Text>
        </TouchableOpacity>
      </View>

      {/* Current Entry Display */}
      {currentEntry && (
        <View style={styles.entryCard}>
          <Text style={styles.entrySpecies}>{currentEntry.species}</Text>
          <Text style={styles.entryCategory}>{currentEntry.category}</Text>
          <View style={styles.entryStats}>
            <Text style={styles.entryStat}>HT: {currentEntry.height}</Text>
            <Text style={styles.entryStat}>WT: {currentEntry.weight}</Text>
          </View>
          <Text style={styles.entryText}>{currentEntry.entryText}</Text>
        </View>
      )}

      {/* Camera Modal */}
      <Modal visible={showCamera} animationType="slide">
        <View style={styles.cameraContainer}>
          <CameraView style={styles.camera} ref={cameraRef}>
            <View style={styles.cameraOverlay}>
              <TouchableOpacity style={styles.captureButton} onPress={takePicture}>
                <View style={styles.captureInner} />
              </TouchableOpacity>
              <TouchableOpacity 
                style={styles.closeButton} 
                onPress={() => setShowCamera(false)}
              >
                <Text style={styles.closeText}>✕</Text>
              </TouchableOpacity>
            </View>
          </CameraView>
        </View>
      </Modal>

      {/* Pokedex Modal */}
      <Modal visible={showPokedex} animationType="slide">
        <View style={styles.pokedexContainer}>
          <View style={styles.pokedexHeader}>
            <Text style={styles.pokedexTitle}>YOUR POKÉDEX</Text>
            <TouchableOpacity onPress={() => setShowPokedex(false)}>
              <Text style={styles.closeText}>✕</Text>
            </TouchableOpacity>
          </View>
          <ScrollView style={styles.pokedexList}>
            {pokedex.map((entry, index) => (
              <TouchableOpacity 
                key={entry.id} 
                style={styles.pokedexItem}
                onPress={() => {
                  setCurrentEntry(entry);
                  setShowPokedex(false);
                }}
              >
                <Text style={styles.pokedexNumber}>#{String(index + 1).padStart(3, '0')}</Text>
                <Text style={styles.pokedexName}>{entry.species}</Text>
                <Text style={styles.pokedexCategory}>{entry.category}</Text>
              </TouchableOpacity>
            ))}
            {pokedex.length === 0 && (
              <Text style={styles.emptyText}>No animals documented yet. Start scanning!</Text>
            )}
          </ScrollView>
        </View>
      </Modal>

      {/* Loading Overlay */}
      {isLoading && (
        <View style={styles.loadingOverlay}>
          <ActivityIndicator size="large" color="#ff0000" />
          <Text style={styles.loadingText}>Analyzing...</Text>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#1a1a2e',
    paddingTop: 50,
  },
  header: {
    alignItems: 'center',
    marginBottom: 20,
  },
  title: {
    fontSize: 32,
    fontWeight: 'bold',
    color: '#ff0000',
    letterSpacing: 4,
  },
  subtitle: {
    fontSize: 14,
    color: '#888',
    marginTop: 5,
  },
  regionInfo: {
    backgroundColor: '#2d2d44',
    padding: 15,
    marginHorizontal: 20,
    borderRadius: 10,
    marginBottom: 20,
  },
  regionName: {
    color: '#fff',
    fontSize: 16,
    fontWeight: 'bold',
  },
  progress: {
    color: '#4ade80',
    fontSize: 14,
    marginTop: 5,
  },
  actions: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    marginBottom: 20,
  },
  button: {
    backgroundColor: '#ff0000',
    paddingVertical: 15,
    paddingHorizontal: 25,
    borderRadius: 10,
  },
  buttonText: {
    color: '#fff',
    fontWeight: 'bold',
    fontSize: 16,
  },
  entryCard: {
    backgroundColor: '#2d2d44',
    margin: 20,
    padding: 20,
    borderRadius: 15,
    borderWidth: 2,
    borderColor: '#ff0000',
  },
  entrySpecies: {
    color: '#fff',
    fontSize: 24,
    fontWeight: 'bold',
  },
  entryCategory: {
    color: '#888',
    fontSize: 14,
    marginTop: 5,
  },
  entryStats: {
    flexDirection: 'row',
    marginTop: 15,
    gap: 20,
  },
  entryStat: {
    color: '#4ade80',
    fontSize: 14,
  },
  entryText: {
    color: '#fff',
    fontSize: 16,
    marginTop: 15,
    lineHeight: 24,
    fontStyle: 'italic',
  },
  cameraContainer: {
    flex: 1,
  },
  camera: {
    flex: 1,
  },
  cameraOverlay: {
    flex: 1,
    backgroundColor: 'transparent',
    justifyContent: 'flex-end',
    alignItems: 'center',
    paddingBottom: 50,
  },
  captureButton: {
    width: 80,
    height: 80,
    borderRadius: 40,
    backgroundColor: 'rgba(255,255,255,0.3)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  captureInner: {
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: '#ff0000',
  },
  closeButton: {
    position: 'absolute',
    top: 50,
    right: 20,
    width: 40,
    height: 40,
    justifyContent: 'center',
    alignItems: 'center',
  },
  closeText: {
    color: '#fff',
    fontSize: 24,
    fontWeight: 'bold',
  },
  pokedexContainer: {
    flex: 1,
    backgroundColor: '#1a1a2e',
    paddingTop: 50,
  },
  pokedexHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 20,
    marginBottom: 20,
  },
  pokedexTitle: {
    color: '#ff0000',
    fontSize: 24,
    fontWeight: 'bold',
  },
  pokedexList: {
    flex: 1,
    paddingHorizontal: 20,
  },
  pokedexItem: {
    backgroundColor: '#2d2d44',
    padding: 15,
    borderRadius: 10,
    marginBottom: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 15,
  },
  pokedexNumber: {
    color: '#888',
    fontSize: 14,
    fontWeight: 'bold',
  },
  pokedexName: {
    color: '#fff',
    fontSize: 18,
    fontWeight: 'bold',
    flex: 1,
  },
  pokedexCategory: {
    color: '#888',
    fontSize: 12,
  },
  emptyText: {
    color: '#888',
    textAlign: 'center',
    marginTop: 50,
    fontSize: 16,
  },
  loadingOverlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(0,0,0,0.8)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  loadingText: {
    color: '#fff',
    marginTop: 15,
    fontSize: 18,
  },
});
