/**
 * Video Compression Service
 * Auto-compresses large videos (>1GB) to 1080p for optimal storage
 * Uses FFmpeg for high-quality H.264 compression
 *
 * Created: Dec 2025
 */

const { spawn } = require('child_process');
const fs = require('fs');
const path = require('path');
const os = require('os');
const crypto = require('crypto');

class VideoCompressionService {
  constructor() {
    // Videos over 1GB get auto-compressed to 1080p
    this.COMPRESSION_THRESHOLD = 1024 * 1024 * 1024; // 1GB
    this.TARGET_HEIGHT = 1080; // 1080p
    this.CRF = 23; // Quality factor (18-28, lower = better quality)
    this.PRESET = 'medium'; // Speed/compression balance
  }

  /**
   * Check if video needs compression based on file size
   * @param {number} fileSizeBytes - File size in bytes
   * @returns {boolean}
   */
  shouldCompress(fileSizeBytes) {
    return fileSizeBytes > this.COMPRESSION_THRESHOLD;
  }

  /**
   * Get video metadata using ffprobe
   * @param {string} inputPath - Path to video file
   * @returns {Promise<{width: number, height: number, duration: number, codec: string}>}
   */
  async getVideoInfo(inputPath) {
    return new Promise((resolve, reject) => {
      const ffprobe = spawn('ffprobe', [
        '-v', 'quiet',
        '-print_format', 'json',
        '-show_streams',
        '-show_format',
        inputPath
      ]);

      let stdout = '';
      let stderr = '';

      ffprobe.stdout.on('data', (data) => { stdout += data.toString(); });
      ffprobe.stderr.on('data', (data) => { stderr += data.toString(); });

      ffprobe.on('close', (code) => {
        if (code !== 0) {
          return reject(new Error(`ffprobe failed: ${stderr}`));
        }

        try {
          const info = JSON.parse(stdout);
          const videoStream = info.streams?.find(s => s.codec_type === 'video');

          resolve({
            width: videoStream?.width || 0,
            height: videoStream?.height || 0,
            duration: parseFloat(info.format?.duration || 0),
            codec: videoStream?.codec_name || 'unknown',
            bitrate: parseInt(info.format?.bit_rate || 0)
          });
        } catch (err) {
          reject(new Error(`Failed to parse ffprobe output: ${err.message}`));
        }
      });

      ffprobe.on('error', reject);
    });
  }

  /**
   * Compress video to 1080p using FFmpeg
   * Returns original path if compression not needed or fails
   *
   * @param {string} inputPath - Path to video file
   * @param {object} options - Compression options
   * @param {function} options.onProgress - Progress callback ({percent, time, speed})
   * @returns {Promise<{path: string, compressed: boolean, originalSize: number, compressedSize?: number, reduction?: number}>}
   */
  async compressVideo(inputPath, options = {}) {
    const originalSize = fs.statSync(inputPath).size;

    // Check if compression is needed
    if (!this.shouldCompress(originalSize)) {
      console.log(`📹 Video ${(originalSize / 1024 / 1024).toFixed(2)}MB - under 1GB threshold, skipping compression`);
      return {
        path: inputPath,
        compressed: false,
        originalSize
      };
    }

    // Get video info to check if already 1080p or smaller
    try {
      const videoInfo = await this.getVideoInfo(inputPath);

      // Skip compression if video is already 1080p or smaller
      if (videoInfo.height <= this.TARGET_HEIGHT) {
        console.log(`📹 Video already ${videoInfo.height}p - skipping compression`);
        return {
          path: inputPath,
          compressed: false,
          originalSize,
          info: videoInfo
        };
      }

      console.log(`📹 Compressing ${videoInfo.height}p video (${(originalSize / 1024 / 1024 / 1024).toFixed(2)}GB) to 1080p...`);
    } catch (infoErr) {
      console.warn(`⚠️ Couldn't get video info, proceeding with compression: ${infoErr.message}`);
    }

    // Generate unique output path
    const outputPath = path.join(
      os.tmpdir(),
      `compressed_${Date.now()}_${crypto.randomBytes(4).toString('hex')}.mp4`
    );

    return new Promise((resolve) => {
      // FFmpeg command for high-quality 1080p compression
      const ffmpegArgs = [
        '-i', inputPath,
        '-vf', `scale=-2:${this.TARGET_HEIGHT}`, // Scale to 1080p, maintain aspect ratio
        '-c:v', 'libx264',
        '-preset', this.PRESET,
        '-crf', String(this.CRF),
        '-c:a', 'aac',
        '-b:a', '192k',
        '-movflags', '+faststart', // Enable streaming playback
        '-y', // Overwrite output
        outputPath
      ];

      console.log(`🎬 FFmpeg: ffmpeg ${ffmpegArgs.join(' ')}`);

      const ffmpeg = spawn('ffmpeg', ffmpegArgs);

      let stderr = '';
      let duration = 0;

      ffmpeg.stderr.on('data', (data) => {
        stderr += data.toString();

        // Parse duration from FFmpeg output
        const durationMatch = stderr.match(/Duration: (\d{2}):(\d{2}):(\d{2})/);
        if (durationMatch && !duration) {
          duration = parseInt(durationMatch[1]) * 3600 +
                    parseInt(durationMatch[2]) * 60 +
                    parseInt(durationMatch[3]);
        }

        // Parse progress
        const timeMatch = data.toString().match(/time=(\d{2}):(\d{2}):(\d{2})/);
        if (timeMatch && duration > 0 && options.onProgress) {
          const currentTime = parseInt(timeMatch[1]) * 3600 +
                             parseInt(timeMatch[2]) * 60 +
                             parseInt(timeMatch[3]);
          const percent = Math.round((currentTime / duration) * 100);

          options.onProgress({
            percent: Math.min(percent, 99), // Cap at 99% until done
            time: `${timeMatch[1]}:${timeMatch[2]}:${timeMatch[3]}`,
            currentSeconds: currentTime,
            totalSeconds: duration
          });
        }
      });

      ffmpeg.on('close', (code) => {
        if (code === 0 && fs.existsSync(outputPath)) {
          const compressedSize = fs.statSync(outputPath).size;
          const reduction = Math.round((1 - compressedSize / originalSize) * 100);

          console.log(`✅ Compression complete: ${(originalSize / 1024 / 1024 / 1024).toFixed(2)}GB → ${(compressedSize / 1024 / 1024).toFixed(2)}MB (${reduction}% reduction)`);

          if (options.onProgress) {
            options.onProgress({ percent: 100 });
          }

          resolve({
            path: outputPath,
            compressed: true,
            originalSize,
            compressedSize,
            reduction
          });
        } else {
          // Compression failed, return original
          console.error(`❌ FFmpeg compression failed (code ${code})`);
          console.error(`   Last stderr: ${stderr.slice(-500)}`);

          // Clean up failed output
          if (fs.existsSync(outputPath)) {
            try { fs.unlinkSync(outputPath); } catch (e) {}
          }

          resolve({
            path: inputPath,
            compressed: false,
            originalSize,
            error: `FFmpeg failed with code ${code}`
          });
        }
      });

      ffmpeg.on('error', (err) => {
        console.error(`❌ FFmpeg spawn error: ${err.message}`);

        // Clean up on error
        if (fs.existsSync(outputPath)) {
          try { fs.unlinkSync(outputPath); } catch (e) {}
        }

        resolve({
          path: inputPath,
          compressed: false,
          originalSize,
          error: err.message
        });
      });
    });
  }

  /**
   * Clean up temporary compressed file after upload
   * @param {string} compressedPath - Path to compressed file
   * @param {string} originalPath - Path to original file
   */
  cleanup(compressedPath, originalPath) {
    // Only delete if it's different from original (i.e., was compressed)
    if (compressedPath && compressedPath !== originalPath && fs.existsSync(compressedPath)) {
      try {
        fs.unlinkSync(compressedPath);
        console.log(`🧹 Cleaned up temp compressed file`);
      } catch (err) {
        console.warn(`⚠️ Failed to cleanup compressed file: ${err.message}`);
      }
    }
  }

  /**
   * Format bytes to human readable string
   */
  formatBytes(bytes) {
    if (bytes === 0) return '0 B';
    const k = 1024;
    const sizes = ['B', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
  }
}

// Export singleton instance
const videoCompressionService = new VideoCompressionService();

module.exports = videoCompressionService;
module.exports.VideoCompressionService = VideoCompressionService;
