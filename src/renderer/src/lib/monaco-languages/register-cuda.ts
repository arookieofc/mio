import {
  conf as cppLanguageConfiguration,
  language as cppMonarchLanguage
} from 'monaco-editor/esm/vs/basic-languages/cpp/cpp.js'
import { createMonarchLanguageRegistration } from './monarch-language-registration'

// Same id and extensions as VS Code's built-in CUDA C++ language.
const CUDA_LANGUAGE_ID = 'cuda-cpp'

const CUDA_KEYWORDS = [
  '__global__',
  '__device__',
  '__host__',
  '__shared__',
  '__constant__',
  '__managed__',
  '__grid_constant__',
  '__forceinline__',
  '__noinline__',
  '__launch_bounds__',
  '__restrict__',
  '__align__',
  'threadIdx',
  'blockIdx',
  'blockDim',
  'gridDim',
  'warpSize',
  'dim3'
]

const CUDA_VECTOR_TYPES = [
  'char',
  'uchar',
  'short',
  'ushort',
  'int',
  'uint',
  'long',
  'ulong',
  'longlong',
  'ulonglong',
  'float',
  'double'
].flatMap((scalar) => [1, 2, 3, 4].map((width) => `${scalar}${width}`))

export const registerCudaLanguage = createMonarchLanguageRegistration(
  {
    id: CUDA_LANGUAGE_ID,
    extensions: ['.cu', '.cuh'],
    aliases: ['CUDA C++', 'CUDA']
  },
  cppLanguageConfiguration,
  // CUDA is a C++ superset, so reuse Monaco's C++ grammar with CUDA identifiers as keywords.
  {
    ...cppMonarchLanguage,
    tokenPostfix: '.cuda',
    keywords: [...cppMonarchLanguage.keywords, ...CUDA_KEYWORDS, ...CUDA_VECTOR_TYPES]
  }
)
