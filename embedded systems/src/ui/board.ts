// Taking a program out of the game and onto a real Pico: the program as a file, and the file that says how to build it.

const includes = (source: string) => [...source.matchAll(/^\s*#\s*include\s*["<]([\w/]+\.h)[">]/gm)].map(m => m[1]!);
/** The libraries whose names can't be told from the header's. The rest are like hardware/pwm.h, which is in hardware_pwm. */
const LIBRARIES: Record<string, string> = { 'pico/mutex.h': 'pico_sync', 'pico/sync.h': 'pico_sync', 'pico/sleep.h': 'hardware_sleep', 'mbedtls/md.h': 'pico_mbedtls', 'FreeRTOS.h': 'FreeRTOS-Kernel-Heap4' };
/** The parts of the Pico's kit that a program asks for, going by what it includes. */
export function kitFor(source: string): string[] {
  const names = includes(source).flatMap(h => LIBRARIES[h] ?? (/^(hardware|pico)\/\w+\.h$/.test(h) ? h.slice(0, -2).replace('/', '_') : [])), sorted = [...new Set(names)].filter(n => n !== 'pico_stdlib' && n !== 'hardware_gpio').sort();
  return ['pico_stdlib', ...sorted];
}
/** What a program needs that isn't in the kit, or that no real board has. */
export function alsoNeeds(source: string): string[] {
  const has = includes(source);
  return [
    ...(has.includes('handover.h') ? ['start_program and handover.h only exist in this game. Take them out, or it won\'t build.'] : []),
    ...(has.includes('FreeRTOS.h') ? ['Tasks come from FreeRTOS, which you have to get as well. Your project needs its FreeRTOS_Kernel_import.cmake, and a FreeRTOSConfig.h.'] : []),
    ...(has.includes('pico/sleep.h') ? ["pico/sleep.h comes from a second kit, pico-extras, which you have to get as well. Your project needs its pico_extras_import.cmake. Newer kits have replaced it with pico_low_power, and that has other names."] : []),
  ];
}
export function buildFile(source: string): string {
  const has = includes(source);
  return `cmake_minimum_required(VERSION 3.13)
include(pico_sdk_import.cmake)
${has.includes('pico/sleep.h') ? 'include(pico_extras_import.cmake)\n' : ''}
project(my_machine C CXX ASM)
set(CMAKE_C_STANDARD 11)
pico_sdk_init()
${has.includes('FreeRTOS.h') ? 'include(FreeRTOS_Kernel_import.cmake)\n' : ''}
add_executable(my_machine main.c)
target_link_libraries(my_machine ${kitFor(source).join(' ')})
pico_add_extra_outputs(my_machine)
`;
}

function save(name: string, text: string) {
  const link = document.createElement('a'), url = URL.createObjectURL(new Blob([text], { type: 'text/plain' }));
  link.href = url;
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

export function createBoard() {
  const dialog = document.getElementById('board') as HTMLDialogElement, also = document.getElementById('board-also')!;
  let program = '';
  document.getElementById('save-program')!.addEventListener('click', () => save('main.c', `${program.trimEnd()}\n`));
  document.getElementById('save-build')!.addEventListener('click', () => save('CMakeLists.txt', buildFile(program)));
  document.getElementById('board-close')!.addEventListener('click', () => dialog.close());
  return {
    open(source: string) {
      const needs = alsoNeeds(source);
      program = source;
      document.getElementById('board-kit')!.textContent = `target_link_libraries(your_project ${kitFor(source).join(' ')})`;
      also.hidden = !needs.length;
      also.textContent = needs.length ? `Before you build it: ${needs.join(' ')}` : '';
      dialog.showModal();
      dialog.scrollTop = 0;
    },
  };
}
