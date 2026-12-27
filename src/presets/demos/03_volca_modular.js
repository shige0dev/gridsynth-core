Mexport const preset03 = {
  "bpm": 120,
  "pages": {
    "0": {
      "name": "03_VolcaModuler",
      "rowDividers": [
        1,
        3,
        5,
        7,
        8,
        10
      ],
      "slots": {
        "0": "DIST4_1",
        "1": "DIST4_2",
        "2": "DIST4_3",
        "3": "CLK1",
        "4": "KEY1",
        "5": "SEQ16_1",
        "8": "VALUE8",
        "9": "SLIDER1",
        "10": "VALUE6",
        "11": "VM1",
        "14": "SCOPE1",
        "15": "SCOPE2",
        "16": "SLIDER2",
        "17": "VALUE5",
        "18": "AR1",
        "19": "SCOPE5",
        "20": "VALUE4",
        "21": "VALUE3",
        "22": "RF1",
        "23": "SCOPE6",
        "27": "SCOPE7",
        "29": "VALUE7",
        "30": "SUB4",
        "31": "SCOPE8",
        "32": "LFO1",
        "33": "NOISE1",
        "34": "SH1",
        "37": "VALUE1",
        "38": "SUB2",
        "39": "SCOPE4",
        "41": "VALUE2",
        "42": "SUB3",
        "43": "SCOPE9",
        "45": "SLIDER4",
        "46": "REVERB1",
        "47": "SPK1",
        "50": "DELAY1",
        "51": "SCOPE3"
      },
      "modules": {
        "DIST4_1": {
          "type": "DIST4",
          "steps": 4,
          "mode": "up"
        },
        "DIST4_2": {
          "type": "DIST4",
          "steps": 3,
          "mode": "up"
        },
        "DIST4_3": {
          "type": "DIST4",
          "steps": 2,
          "mode": "up"
        },
        "CLK1": {
          "type": "CLK",
          "div": "x4",
          "pulseWidthMs": 302,
          "limitPct": 44
        },
        "KEY1": {
          "type": "KEY",
          "octave": 2,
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
          "lastNote": "A2",
          "currentMidi": 45,
          "cv": 1.75,
          "legato": false
        },
        "SEQ16_1": {
          "type": "SEQ16",
          "quantize": true,
          "steps": [
            {
              "cv": 1,
              "active": true,
              "cvActive": true,
              "gate": true
            },
            {
              "cv": 1,
              "active": true,
              "cvActive": true,
              "gate": false
            },
            {
              "cv": 1.583327,
              "active": true,
              "cvActive": true,
              "gate": true
            },
            {
              "cv": 0.999996,
              "active": true,
              "cvActive": true,
              "gate": false
            },
            {
              "cv": 1,
              "active": true,
              "cvActive": true,
              "gate": true
            },
            {
              "cv": 1,
              "active": true,
              "cvActive": true,
              "gate": false
            },
            {
              "cv": 1,
              "active": true,
              "cvActive": true,
              "gate": false
            },
            {
              "cv": 1,
              "active": true,
              "cvActive": true,
              "gate": false
            },
            {
              "cv": 1,
              "active": true,
              "cvActive": true,
              "gate": true
            },
            {
              "cv": 1,
              "active": true,
              "cvActive": true,
              "gate": false
            },
            {
              "cv": 1,
              "active": true,
              "cvActive": true,
              "gate": false
            },
            {
              "cv": 1,
              "active": true,
              "cvActive": true,
              "gate": false
            },
            {
              "cv": 1.66666,
              "active": true,
              "cvActive": true,
              "gate": true
            },
            {
              "cv": 1,
              "active": true,
              "cvActive": true,
              "gate": false
            },
            {
              "cv": 1,
              "active": true,
              "cvActive": true,
              "gate": false
            },
            {
              "cv": 1.999992,
              "active": true,
              "cvActive": true,
              "gate": true
            }
          ]
        },
        "VALUE8": {
          "type": "VALUE",
          "label": "RATIO",
          "val": -1.97,
          "min": -2,
          "max": 2,
          "def": 0,
          "step": 0.01,
          "stepType": "0.01",
          "name": "VALUE"
        },
        "SLIDER1": {
          "type": "VALUE",
          "label": "FOLD",
          "val": 0,
          "min": 0,
          "max": 1,
          "def": 0,
          "step": 0.01,
          "stepType": "0.01",
          "name": "VALUE"
        },
        "VALUE6": {
          "type": "VALUE",
          "label": "MOD",
          "val": 0,
          "min": 0,
          "max": 1,
          "def": 0,
          "step": 0.01,
          "stepType": "0.01",
          "name": "VALUE"
        },
        "VM1": {
          "type": "vmVCO",
          "quantize": true,
          "freq": 220,
          "fold": 0,
          "ratio": 0.25,
          "mod": 0
        },
        "SCOPE1": {
          "type": "SCOPE",
          "timeSpan": 0.05,
          "vRange": 2,
          "trigMode": "auto",
          "opacity": 0.8
        },
        "SCOPE2": {
          "type": "SCOPE",
          "timeSpan": 0.05,
          "vRange": 2,
          "trigMode": "auto",
          "opacity": 0.8
        },
        "SLIDER2": {
          "type": "VALUE",
          "label": "ATTACK",
          "val": 0,
          "min": 0,
          "max": 1,
          "def": 0.7,
          "step": 0.01,
          "stepType": "0.01",
          "name": "VALUE"
        },
        "VALUE5": {
          "type": "VALUE",
          "label": "RELEASE",
          "val": 0.75,
          "min": 0,
          "max": 1,
          "def": 0.7,
          "step": 0.01,
          "stepType": "0.01",
          "name": "VALUE"
        },
        "AR1": {
          "type": "vmAR",
          "curve": "exp",
          "p1": 0.078,
          "p2": 0.981
        },
        "SCOPE5": {
          "type": "SCOPE",
          "timeSpan": 1,
          "vRange": 2,
          "trigMode": "free",
          "opacity": 0.8
        },
        "VALUE4": {
          "type": "VALUE",
          "label": "RF PEAK",
          "val": 0.78,
          "min": 0,
          "max": 1,
          "def": 0.7,
          "step": 0.01,
          "stepType": "0.01",
          "name": "VALUE"
        },
        "VALUE3": {
          "type": "VALUE",
          "label": "RF TIME",
          "val": 0.64,
          "min": 0,
          "max": 1,
          "def": 0.7,
          "step": 0.01,
          "stepType": "0.01",
          "name": "VALUE"
        },
        "RF1": {
          "type": "vmRF",
          "curve": "lin",
          "p1": 0.827,
          "p2": 0.11
        },
        "SCOPE6": {
          "type": "SCOPE",
          "timeSpan": 1,
          "vRange": 2,
          "trigMode": "free",
          "opacity": 0.8
        },
        "SCOPE7": {
          "type": "SCOPE",
          "timeSpan": 1,
          "vRange": 2,
          "trigMode": "free",
          "opacity": 0.8
        },
        "VALUE7": {
          "type": "VALUE",
          "label": "A±BxC",
          "val": 1,
          "min": 0,
          "max": 1,
          "def": 0.7,
          "step": 0.01,
          "stepType": "0.01",
          "name": "VALUE"
        },
        "SUB4": {
          "type": "SUB",
          "targetPage": 4
        },
        "SCOPE8": {
          "type": "SCOPE",
          "timeSpan": 1,
          "vRange": 2,
          "trigMode": "free",
          "opacity": 0.8
        },
        "LFO1": {
          "type": "LFO",
          "waveType": "sine",
          "polarity": "unipolar",
          "syncMode": "free",
          "division": "4/1",
          "period": 12.157666687493752,
          "rate": 0.08225262508871639,
          "depth": 1,
          "phase": 0,
          "duty": 0.5
        },
        "NOISE1": {
          "type": "NOISE",
          "noiseType": "white",
          "tone": 8000,
          "level": 0.8
        },
        "SH1": {
          "type": "SH",
          "glide": 0,
          "scale": 1,
          "polarity": "unipolar"
        },
        "VALUE1": {
          "type": "VALUE",
          "label": "LPG ENV",
          "val": 1,
          "min": 0,
          "max": 1,
          "def": 1,
          "step": 0.01,
          "stepType": "0.01",
          "name": "VALUE"
        },
        "SUB2": {
          "type": "SUB",
          "targetPage": 2,
          "subType": "LowPassGate",
          "manifest": {
            "description": "バクトール風ローパスゲート（VCF + VCA セット＆VALUE 適用度調整）",
            "ports": {
              "wave_in": {
                "pin": "PIN5",
                "signal": "audio"
              },
              "cv_in": {
                "pin": "PIN4",
                "signal": "cv"
              },
              "wave_out": {
                "pin": "PIN10",
                "signal": "audio"
              }
            }
          }
        },
        "SCOPE4": {
          "type": "SCOPE",
          "timeSpan": 0.1,
          "vRange": 2,
          "trigMode": "free",
          "opacity": 0.8
        },
        "VALUE2": {
          "type": "VALUE",
          "label": "LPG ENV",
          "val": 0.92,
          "min": 0,
          "max": 1,
          "def": 1,
          "step": 0.01,
          "stepType": "0.01",
          "name": "VALUE"
        },
        "SUB3": {
          "type": "SUB",
          "targetPage": 3,
          "subType": "LowPassGate",
          "manifest": {
            "description": "バクトール風ローパスゲート（VCF + VCA セット＆VALUE 適用度調整）",
            "ports": {
              "wave_in": {
                "pin": "PIN5",
                "signal": "audio"
              },
              "cv_in": {
                "pin": "PIN4",
                "signal": "cv"
              },
              "wave_out": {
                "pin": "PIN10",
                "signal": "audio"
              }
            }
          }
        },
        "SCOPE9": {
          "type": "SCOPE",
          "timeSpan": 1,
          "vRange": 2,
          "trigMode": "free",
          "opacity": 0.8
        },
        "SLIDER4": {
          "type": "VALUE",
          "label": "SPACE",
          "val": 0.74,
          "min": 0,
          "max": 1,
          "def": 0.74,
          "step": 0.01,
          "stepType": "0.01",
          "name": "VALUE"
        },
        "REVERB1": {
          "type": "REVERB",
          "time": 1,
          "damp": 8500,
          "space": 0.75,
          "mix": 0.74,
          "mode": "fb"
        },
        "SPK1": {
          "type": "SPK",
          "masterVol": 0.4
        },
        "DELAY1": {
          "type": "DELAY",
          "delayTime": 0.3,
          "feedback": 0.4,
          "mix": 0.5
        },
        "SCOPE3": {
          "type": "SCOPE",
          "timeSpan": 1,
          "vRange": 2,
          "trigMode": "free",
          "opacity": 0.8
        }
      },
      "connections": [
        {
          "from": {
            "moduleId": "REVERB1",
            "port": "wave_out"
          },
          "to": {
            "moduleId": "SPK1",
            "port": "wave_in_l"
          }
        },
        {
          "from": {
            "moduleId": "REVERB1",
            "port": "wave_out"
          },
          "to": {
            "moduleId": "SPK1",
            "port": "wave_in_r"
          }
        },
        {
          "from": {
            "moduleId": "SLIDER4",
            "port": "cv_out"
          },
          "to": {
            "moduleId": "REVERB1",
            "port": "cv_in"
          }
        },
        {
          "from": {
            "moduleId": "CLK1",
            "port": "gate_out"
          },
          "to": {
            "moduleId": "DIST4_2",
            "port": "gate_in"
          }
        },
        {
          "from": {
            "moduleId": "CLK1",
            "port": "gate_out"
          },
          "to": {
            "moduleId": "DIST4_1",
            "port": "gate_in"
          }
        },
        {
          "from": {
            "moduleId": "CLK1",
            "port": "gate_out"
          },
          "to": {
            "moduleId": "SEQ16_1",
            "port": "gate_in"
          }
        },
        {
          "from": {
            "moduleId": "SUB2",
            "port": "PIN10_out"
          },
          "to": {
            "moduleId": "REVERB1",
            "port": "wave_in"
          }
        },
        {
          "from": {
            "moduleId": "SUB3",
            "port": "PIN10_out"
          },
          "to": {
            "moduleId": "REVERB1",
            "port": "wave_in"
          }
        },
        {
          "from": {
            "moduleId": "VALUE2",
            "port": "cv_out"
          },
          "to": {
            "moduleId": "SUB3",
            "port": "PIN4_in"
          }
        },
        {
          "from": {
            "moduleId": "VALUE1",
            "port": "cv_out"
          },
          "to": {
            "moduleId": "SUB2",
            "port": "PIN4_in"
          }
        },
        {
          "from": {
            "moduleId": "VALUE7",
            "port": "cv_out"
          },
          "to": {
            "moduleId": "SUB4",
            "port": "PIN5_in"
          }
        },
        {
          "from": {
            "moduleId": "VALUE5",
            "port": "cv_out"
          },
          "to": {
            "moduleId": "AR1",
            "port": "release_in"
          }
        },
        {
          "from": {
            "moduleId": "SLIDER2",
            "port": "cv_out"
          },
          "to": {
            "moduleId": "AR1",
            "port": "attack_in"
          }
        },
        {
          "from": {
            "moduleId": "VALUE4",
            "port": "cv_out"
          },
          "to": {
            "moduleId": "RF1",
            "port": "peak_cv"
          }
        },
        {
          "from": {
            "moduleId": "VALUE3",
            "port": "cv_out"
          },
          "to": {
            "moduleId": "RF1",
            "port": "time_cv"
          }
        },
        {
          "from": {
            "moduleId": "REVERB1",
            "port": "wave_out"
          },
          "to": {
            "moduleId": "SCOPE3",
            "port": "cv_in"
          }
        },
        {
          "from": {
            "moduleId": "CLK1",
            "port": "gate_out"
          },
          "to": {
            "moduleId": "DIST4_3",
            "port": "gate_in"
          }
        },
        {
          "from": {
            "moduleId": "SUB2",
            "port": "PIN10_out"
          },
          "to": {
            "moduleId": "SCOPE4",
            "port": "cv_in"
          }
        },
        {
          "from": {
            "moduleId": "KEY1",
            "port": "cv_out"
          },
          "to": {
            "moduleId": "VM1",
            "port": "cv_in"
          }
        },
        {
          "from": {
            "moduleId": "VM1",
            "port": "mod_out"
          },
          "to": {
            "moduleId": "SCOPE1",
            "port": "cv_in"
          }
        },
        {
          "from": {
            "moduleId": "VM1",
            "port": "mod_out"
          },
          "to": {
            "moduleId": "SCOPE1",
            "port": "trig_in"
          }
        },
        {
          "from": {
            "moduleId": "VM1",
            "port": "wave_out"
          },
          "to": {
            "moduleId": "SCOPE2",
            "port": "cv_in"
          }
        },
        {
          "from": {
            "moduleId": "VM1",
            "port": "wave_out"
          },
          "to": {
            "moduleId": "SCOPE2",
            "port": "trig_in"
          }
        },
        {
          "from": {
            "moduleId": "VM1",
            "port": "wave_out"
          },
          "to": {
            "moduleId": "SUB2",
            "port": "PIN5_in"
          }
        },
        {
          "from": {
            "moduleId": "AR1",
            "port": "cv_out"
          },
          "to": {
            "moduleId": "SCOPE5",
            "port": "cv_in"
          }
        },
        {
          "from": {
            "moduleId": "AR1",
            "port": "cv_out"
          },
          "to": {
            "moduleId": "SUB2",
            "port": "PIN3_in"
          }
        },
        {
          "from": {
            "moduleId": "RF1",
            "port": "cv_out"
          },
          "to": {
            "moduleId": "SUB4",
            "port": "PIN4_in"
          }
        },
        {
          "from": {
            "moduleId": "RF1",
            "port": "cv_out"
          },
          "to": {
            "moduleId": "SCOPE6",
            "port": "cv_in"
          }
        },
        {
          "from": {
            "moduleId": "SUB4",
            "port": "PIN10_out"
          },
          "to": {
            "moduleId": "SCOPE8",
            "port": "cv_in"
          }
        },
        {
          "from": {
            "moduleId": "SUB3",
            "port": "PIN10_out"
          },
          "to": {
            "moduleId": "SCOPE9",
            "port": "cv_in"
          }
        },
        {
          "from": {
            "moduleId": "KEY1",
            "port": "gate_out"
          },
          "to": {
            "moduleId": "AR1",
            "port": "gate_in"
          }
        },
        {
          "from": {
            "moduleId": "SEQ16_1",
            "port": "gate_out"
          },
          "to": {
            "moduleId": "AR1",
            "port": "gate_in"
          }
        },
        {
          "from": {
            "moduleId": "SEQ16_1",
            "port": "cv_out"
          },
          "to": {
            "moduleId": "VM1",
            "port": "cv_in"
          }
        },
        {
          "from": {
            "moduleId": "VALUE8",
            "port": "cv_out"
          },
          "to": {
            "moduleId": "VM1",
            "port": "ratio_cv"
          }
        },
        {
          "from": {
            "moduleId": "SLIDER1",
            "port": "cv_out"
          },
          "to": {
            "moduleId": "VM1",
            "port": "fold_cv"
          }
        },
        {
          "from": {
            "moduleId": "VALUE6",
            "port": "cv_out"
          },
          "to": {
            "moduleId": "VM1",
            "port": "mod_cv"
          }
        },
        {
          "from": {
            "moduleId": "DIST4_2",
            "port": "cv_out1"
          },
          "to": {
            "moduleId": "VM1",
            "port": "cv_in"
          }
        }
      ]
    },
    "2": {
      "name": "LPG",
      "subType": "LowPassGate",
      "sourceTemplateId": "FACTORY_LPG",
      "manifest": {
        "description": "バクトール風ローパスゲート（VCF + VCA セット＆VALUE 適用度調整）",
        "ports": {
          "wave_in": {
            "pin": "PIN5",
            "signal": "audio"
          },
          "cv_in": {
            "pin": "PIN4",
            "signal": "cv"
          },
          "wave_out": {
            "pin": "PIN10",
            "signal": "audio"
          }
        }
      },
      "slots": {
        "2": "SUB_IO1",
        "5": "VCF1",
        "6": "VCA1",
        "9": "MATH2_1"
      },
      "modules": {
        "SUB_IO1": {
          "type": "SUB_IO"
        },
        "VCF1": {
          "type": "VCF",
          "filterType": "lowpass",
          "cutoff": 420,
          "q": 6,
          "modDepth": 2600
        },
        "VCA1": {
          "type": "VCA",
          "level": 0,
          "cvDepth": 1
        },
        "MATH2_1": {
          "type": "MATH2",
          "mode": "MULTI",
          "valA": 0,
          "valB": 1
        }
      },
      "connections": [
        {
          "from": {
            "moduleId": "SUB_IO1",
            "port": "PIN5_out"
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
            "moduleId": "VCA1",
            "port": "wave_in"
          }
        },
        {
          "from": {
            "moduleId": "SUB_IO1",
            "port": "PIN4_out"
          },
          "to": {
            "moduleId": "MATH2_1",
            "port": "cv_in_a"
          }
        },
        {
          "from": {
            "moduleId": "MATH2_1",
            "port": "cv_out"
          },
          "to": {
            "moduleId": "VCF1",
            "port": "cv_in"
          }
        },
        {
          "from": {
            "moduleId": "MATH2_1",
            "port": "cv_out"
          },
          "to": {
            "moduleId": "VCA1",
            "port": "cv_in"
          }
        },
        {
          "from": {
            "moduleId": "VCA1",
            "port": "wave_out"
          },
          "to": {
            "moduleId": "SUB_IO1",
            "port": "PIN10_in"
          }
        },
        {
          "from": {
            "moduleId": "SUB_IO1",
            "port": "PIN3_out"
          },
          "to": {
            "moduleId": "MATH2_1",
            "port": "cv_in_b"
          }
        }
      ]
    },
    "3": {
      "name": "LPG_1",
      "subType": "LowPassGate",
      "sourceTemplateId": "FACTORY_LPG",
      "manifest": {
        "description": "バクトール風ローパスゲート（VCF + VCA セット＆VALUE 適用度調整）",
        "ports": {
          "wave_in": {
            "pin": "PIN5",
            "signal": "audio"
          },
          "cv_in": {
            "pin": "PIN4",
            "signal": "cv"
          },
          "wave_out": {
            "pin": "PIN10",
            "signal": "audio"
          }
        }
      },
      "slots": {
        "2": "SUB_IO1",
        "5": "VCF1",
        "6": "VCA1",
        "9": "MATH2_1",
        "10": "VALUE_1"
      },
      "modules": {
        "SUB_IO1": {
          "type": "SUB_IO"
        },
        "VCF1": {
          "type": "VCF",
          "filterType": "lowpass",
          "cutoff": 420,
          "q": 6,
          "modDepth": 2600
        },
        "VCA1": {
          "type": "VCA",
          "level": 0,
          "cvDepth": 1
        },
        "MATH2_1": {
          "type": "MATH2",
          "mode": "MULTI",
          "valA": 0,
          "valB": 1
        },
        "VALUE_1": {
          "type": "VALUE",
          "label": "AMOUNT",
          "val": 1,
          "min": 0,
          "max": 1,
          "def": 1,
          "step": 0.01,
          "stepType": "0.01",
          "name": "VALUE"
        }
      },
      "connections": [
        {
          "from": {
            "moduleId": "SUB_IO1",
            "port": "PIN5_out"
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
            "moduleId": "VCA1",
            "port": "wave_in"
          }
        },
        {
          "from": {
            "moduleId": "SUB_IO1",
            "port": "PIN4_out"
          },
          "to": {
            "moduleId": "MATH2_1",
            "port": "cv_in_a"
          }
        },
        {
          "from": {
            "moduleId": "MATH2_1",
            "port": "cv_out"
          },
          "to": {
            "moduleId": "VCF1",
            "port": "cv_in"
          }
        },
        {
          "from": {
            "moduleId": "MATH2_1",
            "port": "cv_out"
          },
          "to": {
            "moduleId": "VCA1",
            "port": "cv_in"
          }
        },
        {
          "from": {
            "moduleId": "VCA1",
            "port": "wave_out"
          },
          "to": {
            "moduleId": "SUB_IO1",
            "port": "PIN10_in"
          }
        },
        {
          "from": {
            "moduleId": "SUB_IO1",
            "port": "PIN3_out"
          },
          "to": {
            "moduleId": "MATH2_1",
            "port": "cv_in_b"
          }
        }
      ]
    },
    "4": {
      "name": "A+BxC A-BxC",
      "slots": {
        "2": "SUB_IO1",
        "5": "MATH2_1",
        "7": "MATH2_3",
        "10": "MATH2_2"
      },
      "modules": {
        "SUB_IO1": {
          "type": "SUB_IO"
        },
        "MATH2_1": {
          "type": "MATH2",
          "mode": "ADD",
          "valA": 0,
          "valB": 1
        },
        "MATH2_3": {
          "type": "MATH2",
          "mode": "DIFF",
          "valA": 0,
          "valB": 1
        },
        "MATH2_2": {
          "type": "MATH2",
          "mode": "MULTI",
          "valA": 0,
          "valB": 1
        }
      },
      "connections": [
        {
          "from": {
            "moduleId": "SUB_IO1",
            "port": "PIN3_out"
          },
          "to": {
            "moduleId": "MATH2_1",
            "port": "cv_in_a"
          }
        },
        {
          "from": {
            "moduleId": "SUB_IO1",
            "port": "PIN3_out"
          },
          "to": {
            "moduleId": "MATH2_3",
            "port": "cv_in_a"
          }
        },
        {
          "from": {
            "moduleId": "SUB_IO1",
            "port": "PIN4_out"
          },
          "to": {
            "moduleId": "MATH2_2",
            "port": "cv_in_a"
          }
        },
        {
          "from": {
            "moduleId": "SUB_IO1",
            "port": "PIN5_out"
          },
          "to": {
            "moduleId": "MATH2_2",
            "port": "cv_in_b"
          }
        },
        {
          "from": {
            "moduleId": "MATH2_2",
            "port": "cv_out"
          },
          "to": {
            "moduleId": "MATH2_1",
            "port": "cv_in_b"
          }
        },
        {
          "from": {
            "moduleId": "MATH2_2",
            "port": "cv_out"
          },
          "to": {
            "moduleId": "MATH2_3",
            "port": "cv_in_b"
          }
        },
        {
          "from": {
            "moduleId": "MATH2_1",
            "port": "cv_out"
          },
          "to": {
            "moduleId": "SUB_IO1",
            "port": "PIN10_in"
          }
        },
        {
          "from": {
            "moduleId": "MATH2_3",
            "port": "cv_out"
          },
          "to": {
            "moduleId": "SUB_IO1",
            "port": "PIN11_in"
          }
        }
      ]
    }
  }
};
