import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  Image,
  StyleSheet,
  ScrollView,
  Alert,
  ActivityIndicator,
  Platform,
  Vibration,
  Modal,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import * as ImagePicker from 'expo-image-picker';
import { Audio } from 'expo-av';

import { uploadPhoto } from './src/services/api';
import { createAlertWebSocket } from './src/services/websocket';

const HERB_OPTIONS = [
  { code: 'danggui', label: '当归' },
  { code: 'renshen', label: '人参' },
  { code: 'huangqi', label: '黄芪' },
  { code: 'gouqi', label: '枸杞' },
  { code: 'default', label: '其他' },
];

const STATUS_MAP = {
  drying: { label: '晾晒中', color: '#4A90D9' },
  done: { label: '已完成', color: '#2ECC71' },
  overexposed: { label: '过度暴晒', color: '#E74C3C' },
};

const ALARM_SOUND = require('./assets/alarm.mp3');

export default function App() {
  const [photoUri, setPhotoUri] = useState(null);
  const [herbCode, setHerbCode] = useState('danggui');
  const [uvIndex, setUvIndex] = useState('5');
  const [elapsedHours, setElapsedHours] = useState('0');
  const [note, setNote] = useState('');
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState(null);

  const [alertActive, setAlertActive] = useState(false);
  const [alertReason, setAlertReason] = useState('');
  const [wsConnected, setWsConnected] = useState(false);
  const [showAlertModal, setShowAlertModal] = useState(false);

  const soundRef = useRef(null);
  const vibrationIntervalRef = useRef(null);
  const wsRef = useRef(null);

  const playAlarm = useCallback(async () => {
    try {
      if (soundRef.current) {
        await soundRef.current.unloadAsync();
      }
      const { sound } = await Audio.Sound.createAsync(
        ALARM_SOUND,
        { isLooping: true, volume: 1.0 }
      );
      soundRef.current = sound;
      await sound.playAsync();
    } catch (e) {
      console.error('Failed to play alarm:', e);
      if (Platform.OS !== 'web') {
        Vibration.vibrate([0, 1000, 500, 1000, 500, 1000], true);
        vibrationIntervalRef.current = setInterval(() => {
          Vibration.vibrate([0, 1000, 500, 1000, 500, 1000], false);
        }, 3000);
      }
    }
  }, []);

  const stopAlarm = useCallback(async () => {
    try {
      if (soundRef.current) {
        await soundRef.current.stopAsync();
        await soundRef.current.unloadAsync();
        soundRef.current = null;
      }
    } catch (e) {
      console.error('Failed to stop alarm:', e);
    }
    if (vibrationIntervalRef.current) {
      clearInterval(vibrationIntervalRef.current);
      vibrationIntervalRef.current = null;
    }
    if (Platform.OS !== 'web') {
      Vibration.cancel();
    }
  }, []);

  const handleDismissAlert = useCallback(() => {
    setShowAlertModal(false);
  }, []);

  useEffect(() => {
    const ws = createAlertWebSocket();
    wsRef.current = ws;

    const unsubscribe = ws.on((event) => {
      if (event.type === 'connected') {
        setWsConnected(true);
      } else if (event.type === 'disconnected') {
        setWsConnected(false);
      } else if (event.type === 'registered') {
        if (event.alert_active) {
          setAlertActive(true);
          setAlertReason(event.alert_reason || '');
          setShowAlertModal(true);
          playAlarm();
        }
      } else if (event.type === 'emergency_alert') {
        if (event.active) {
          setAlertActive(true);
          setAlertReason(event.reason || '');
          setShowAlertModal(true);
          playAlarm();
        } else {
          setAlertActive(false);
          setAlertReason('');
          setShowAlertModal(false);
          stopAlarm();
        }
      }
    });

    ws.connect();

    return () => {
      unsubscribe();
      ws.disconnect();
      stopAlarm();
    };
  }, [playAlarm, stopAlarm]);

  useEffect(() => {
    return () => {
      stopAlarm();
    };
  }, [stopAlarm]);

  const handleTakePhoto = async () => {
    const { status } = await ImagePicker.requestCameraPermissionsAsync();
    if (status !== 'granted') {
      Alert.alert('需要相机权限');
      return;
    }
    const result = await ImagePicker.launchCameraAsync({
      mediaTypes: ['images'],
      quality: 0.8,
      allowsEditing: true,
      aspect: [4, 3],
    });
    if (!result.canceled && result.assets[0]) {
      setPhotoUri(result.assets[0].uri);
      setResult(null);
    }
  };

  const handlePickImage = async () => {
    const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (status !== 'granted') {
      Alert.alert('需要相册权限');
      return;
    }
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      quality: 0.8,
      allowsEditing: true,
      aspect: [4, 3],
    });
    if (!result.canceled && result.assets[0]) {
      setPhotoUri(result.assets[0].uri);
      setResult(null);
    }
  };

  const handleUpload = async () => {
    if (!photoUri) {
      Alert.alert('请先拍摄或选择一张照片');
      return;
    }
    setLoading(true);
    setResult(null);
    try {
      const data = await uploadPhoto({
        photoUri,
        herbCode,
        uvIndex: parseFloat(uvIndex) || 0,
        elapsedHours: parseFloat(elapsedHours) || 0,
        note,
      });
      setResult(data.data);
    } catch (err) {
      Alert.alert('上传失败', err.message);
    } finally {
      setLoading(false);
    }
  };

  const renderResult = () => {
    if (!result) return null;
    const drying = result.drying;
    const st = STATUS_MAP[drying.status] || STATUS_MAP.drying;
    return (
      <View style={styles.resultCard}>
        <Text style={styles.resultTitle}>分析结果</Text>
        <View style={styles.resultRow}>
          <Text style={styles.resultLabel}>药材</Text>
          <Text style={styles.resultValue}>{result.herb_name}</Text>
        </View>
        <View style={styles.progressBarBg}>
          <View
            style={[
              styles.progressBarFg,
              { width: `${(drying.progress * 100).toFixed(1)}%` },
            ]}
          />
        </View>
        <View style={styles.resultRow}>
          <Text style={styles.resultLabel}>干燥进度</Text>
          <Text style={styles.resultValue}>
            {(drying.progress * 100).toFixed(1)}%
          </Text>
        </View>
        <View style={styles.resultRow}>
          <Text style={styles.resultLabel}>含水率</Text>
          <Text style={styles.resultValue}>
            {(drying.moisture * 100).toFixed(1)}%
          </Text>
        </View>
        <View style={styles.resultRow}>
          <Text style={styles.resultLabel}>状态</Text>
          <Text style={[styles.statusBadge, { backgroundColor: st.color }]}>
            {st.label}
          </Text>
        </View>
        <View style={styles.resultRow}>
          <Text style={styles.resultLabel}>预计剩余</Text>
          <Text style={styles.resultValue}>{drying.remaining_hours} 小时</Text>
        </View>
        <Text style={styles.suggestion}>{drying.suggestion}</Text>
      </View>
    );
  };

  return (
    <SafeAreaView style={styles.safe}>
      <ScrollView contentContainerStyle={styles.container}>
        <View style={styles.statusBar}>
          <View style={[styles.statusDot, { backgroundColor: wsConnected ? '#2ECC71' : '#9e9e9e' }]} />
          <Text style={styles.statusText}>
            {wsConnected ? '已连接报警服务' : '连接中...'}
          </Text>
        </View>

        <Text style={styles.title}>药材晾晒助手</Text>
        <Text style={styles.subtitle}>拍照上传 · 智能分析晾晒状态</Text>

        <View style={styles.photoRow}>
          <TouchableOpacity style={styles.photoBtn} onPress={handleTakePhoto}>
            <Text style={styles.photoBtnText}>📷 拍照</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.photoBtn} onPress={handlePickImage}>
            <Text style={styles.photoBtnText}>🖼 相册</Text>
          </TouchableOpacity>
        </View>

        {photoUri && (
          <Image source={{ uri: photoUri }} style={styles.preview} />
        )}

        <Text style={styles.sectionLabel}>选择药材</Text>
        <View style={styles.herbRow}>
          {HERB_OPTIONS.map((opt) => (
            <TouchableOpacity
              key={opt.code}
              style={[
                styles.herbChip,
                herbCode === opt.code && styles.herbChipActive,
              ]}
              onPress={() => setHerbCode(opt.code)}
            >
              <Text
                style={[
                  styles.herbChipText,
                  herbCode === opt.code && styles.herbChipTextActive,
                ]}
              >
                {opt.label}
              </Text>
            </TouchableOpacity>
          ))}
        </View>

        <Text style={styles.sectionLabel}>紫外线指数 (0-12)</Text>
        <TextInput
          style={styles.input}
          value={uvIndex}
          onChangeText={setUvIndex}
          keyboardType="numeric"
          placeholder="例如 6.5"
        />

        <Text style={styles.sectionLabel}>已晾晒时长 (小时)</Text>
        <TextInput
          style={styles.input}
          value={elapsedHours}
          onChangeText={setElapsedHours}
          keyboardType="numeric"
          placeholder="例如 8"
        />

        <Text style={styles.sectionLabel}>备注（选填）</Text>
        <TextInput
          style={[styles.input, styles.inputMultiline]}
          value={note}
          onChangeText={setNote}
          multiline
          placeholder="例如 上午在东晒场"
        />

        <TouchableOpacity
          style={[styles.uploadBtn, loading && styles.uploadBtnDisabled]}
          onPress={handleUpload}
          disabled={loading}
        >
          {loading ? (
            <ActivityIndicator color="#fff" />
          ) : (
            <Text style={styles.uploadBtnText}>上传并分析</Text>
          )}
        </TouchableOpacity>

        {renderResult()}
      </ScrollView>

      <Modal
        visible={showAlertModal}
        animationType="slide"
        transparent={true}
        onRequestClose={handleDismissAlert}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalIcon}>🚨</Text>
              <Text style={styles.modalTitle}>紧急收药警报</Text>
            </View>
            <Text style={styles.modalReason}>
              {alertReason || '天气预报将有雨'}
            </Text>
            <Text style={styles.modalInstruction}>
              请立即前往晾晒场收取药材！
            </Text>
            <TouchableOpacity
              style={styles.modalDismissBtn}
              onPress={handleDismissAlert}
            >
              <Text style={styles.modalDismissText}>我已知晓，前往收药</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: '#f5f0e8' },
  container: { padding: 20, paddingBottom: 40 },
  statusBar: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 10,
  },
  statusDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    marginRight: 6,
  },
  statusText: {
    fontSize: 12,
    color: '#7a6a55',
  },
  title: { fontSize: 26, fontWeight: 'bold', color: '#3a2e1f', marginTop: 10 },
  subtitle: { fontSize: 14, color: '#7a6a55', marginTop: 4, marginBottom: 20 },
  photoRow: { flexDirection: 'row', gap: 12, marginBottom: 16 },
  photoBtn: {
    flex: 1,
    backgroundColor: '#8B6914',
    padding: 14,
    borderRadius: 10,
    alignItems: 'center',
  },
  photoBtnText: { color: '#fff', fontSize: 16, fontWeight: '600' },
  preview: {
    width: '100%',
    height: 220,
    borderRadius: 12,
    marginBottom: 16,
    backgroundColor: '#ddd',
  },
  sectionLabel: {
    fontSize: 14,
    fontWeight: '600',
    color: '#3a2e1f',
    marginTop: 8,
    marginBottom: 8,
  },
  herbRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 8 },
  herbChip: {
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 20,
    backgroundColor: '#e0d5c3',
  },
  herbChipActive: { backgroundColor: '#8B6914' },
  herbChipText: { color: '#5a4a35', fontSize: 14 },
  herbChipTextActive: { color: '#fff' },
  input: {
    backgroundColor: '#fff',
    borderWidth: 1,
    borderColor: '#d4c9b8',
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 15,
    marginBottom: 8,
    color: '#3a2e1f',
  },
  inputMultiline: { minHeight: 60, textAlignVertical: 'top' },
  uploadBtn: {
    backgroundColor: '#2E7D32',
    padding: 16,
    borderRadius: 10,
    alignItems: 'center',
    marginTop: 16,
  },
  uploadBtnDisabled: { backgroundColor: '#9e9e9e' },
  uploadBtnText: { color: '#fff', fontSize: 16, fontWeight: 'bold' },
  resultCard: {
    marginTop: 20,
    backgroundColor: '#fff',
    borderRadius: 12,
    padding: 16,
    shadowColor: '#000',
    shadowOpacity: 0.1,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 2 },
    elevation: 3,
  },
  resultTitle: { fontSize: 18, fontWeight: 'bold', color: '#3a2e1f', marginBottom: 12 },
  resultRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  resultLabel: { fontSize: 14, color: '#7a6a55' },
  resultValue: { fontSize: 15, fontWeight: '600', color: '#3a2e1f' },
  progressBarBg: {
    height: 8,
    backgroundColor: '#e0d5c3',
    borderRadius: 4,
    marginVertical: 8,
    overflow: 'hidden',
  },
  progressBarFg: { height: '100%', backgroundColor: '#2ECC71', borderRadius: 4 },
  statusBadge: {
    color: '#fff',
    paddingHorizontal: 10,
    paddingVertical: 3,
    borderRadius: 12,
    fontSize: 12,
    overflow: 'hidden',
  },
  suggestion: {
    marginTop: 12,
    padding: 10,
    backgroundColor: '#f5f0e8',
    borderRadius: 8,
    fontSize: 14,
    color: '#5a4a35',
    lineHeight: 20,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.7)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  modalContent: {
    backgroundColor: '#fff',
    borderRadius: 20,
    padding: 30,
    width: '100%',
    maxWidth: 400,
    alignItems: 'center',
  },
  modalHeader: {
    alignItems: 'center',
    marginBottom: 20,
  },
  modalIcon: {
    fontSize: 60,
    marginBottom: 10,
  },
  modalTitle: {
    fontSize: 24,
    fontWeight: 'bold',
    color: '#E74C3C',
  },
  modalReason: {
    fontSize: 18,
    color: '#3a2e1f',
    marginBottom: 10,
    textAlign: 'center',
  },
  modalInstruction: {
    fontSize: 16,
    color: '#7a6a55',
    marginBottom: 30,
    textAlign: 'center',
  },
  modalDismissBtn: {
    backgroundColor: '#E74C3C',
    paddingVertical: 14,
    paddingHorizontal: 30,
    borderRadius: 10,
    width: '100%',
    alignItems: 'center',
  },
  modalDismissText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: 'bold',
  },
});
