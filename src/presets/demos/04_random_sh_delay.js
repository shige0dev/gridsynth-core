export const preset04 = {
  "bpm": 120,
  "pages": {
    "0": {
      "name": "",
      "slots": {
        "0": "CLK1",
        "1": "SH1",
        "2": "VCO1",
        "3": "VCF1",
        "4": "SPK1",
        "6": "KEY1",
        "7": "KEY2",
        "8": "DELAY1"
      },
      "modules": {
        "CLK1": {
          "type": "CLK",
          "div": "x2",
          "pulseWidthMs": 30,
          "limitPct": 90
        },
        "SH1": {
          "type": "SH",
          "glide": 0,
          "scale": 0.9,
          "polarity": "unipolar"
        },
        "VCO1": {
          "type": "VCO",
          "channels": 1,
          "quantize": true,
          "wave": "triangle",
          "freq1": 160,
          "freq2": 220,
          "freq3": 220,
          "freq4": 220
        },
        "VCF1": {
          "type": "VCF",
          "filterType": "lowpass",
          "cutoff": 2400,
          "q": 2.2,
          "modDepth": 1000
        },
        "SPK1": {
          "type": "SPK",
          "masterVol": 0.31
        },
        "KEY1": {
          "type": "KEY",
          "octave": 1,
          "root": 0,
          "scale": "CUSTOM",
          "mask": [
            1,
            0,
            0,
            0,
            1,
            0,
            0,
            1,
            0,
            1,
            0,
            1
          ],
          "lastNote": "E1",
          "currentMidi": 28,
          "cv": 0.3333333333333333,
          "legato": false
        },
        "DELAY1": {
          "type": "DELAY",
          "delayTime": 0.38,
          "feedback": 0.58,
          "mix": 0.38
        },
        "KEY2": {
          "type": "KEY",
          "octave": 3,
          "root": 0,
          "scale": "CHROMATIC",
          "mask": [
            1,
            1,
            1,
            1,
            1,
            1,
            1,
            1,
            1,
            1,
            1,
            1
          ],
          "lastNote": "F3",
          "currentMidi": 53,
          "cv": 2.4166666666666665,
          "legato": false
        }
      },
      "connections": [
        {
          "from": {
            "moduleId": "CLK1",
            "port": "gate_out"
          },
          "to": {
            "moduleId": "SH1",
            "port": "trig_in"
          }
        },
        {
          "from": {
            "moduleId": "VCO1",
            "port": "wave_out"
          },
          "to": {
            "moduleId": "VCF1",
            "port": "wave_in"
          }
        },
        {
          "from": {
            "moduleId": "VCF1",
            "port": "wave_out"
          },
          "to": {
            "moduleId": "DELAY1",
            "port": "wave_in"
          }
        },
        {
          "from": {
            "moduleId": "DELAY1",
            "port": "wave_out"
          },
          "to": {
            "moduleId": "SPK1",
            "port": "wave_in_l"
          }
        },
        {
          "from": {
            "moduleId": "DELAY1",
            "port": "wave_out"
          },
          "to": {
            "moduleId": "SPK1",
            "port": "wave_in_r"
          }
        },
        {
          "from": {
            "moduleId": "SH1",
            "port": "cv_out"
          },
          "to": {
            "moduleId": "KEY1",
            "port": "cv_in"
          }
        },
        {
          "from": {
            "moduleId": "KEY1",
            "port": "cv_out"
          },
          "to": {
            "moduleId": "VCO1",
            "port": "cv_in"
          }
        },
        {
          "from": {
            "moduleId": "KEY2",
            "port": "cv_out"
          },
          "to": {
            "moduleId": "VCO1",
            "port": "cv_in"
          }
        }
      ]
    }
  }
};
