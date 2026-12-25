/* Tells valgrind which bytes are secret. It then takes them for memory that was never written, follows them through the program, and
   reports each branch and each address that depends on one. Outside valgrind, and where its header is missing, this does nothing. */
#include <stddef.h>
#if defined(__has_include)
#if __has_include(<valgrind/memcheck.h>)
#include <valgrind/memcheck.h>
#endif
#endif
#ifndef VALGRIND_MAKE_MEM_UNDEFINED
#define VALGRIND_MAKE_MEM_UNDEFINED(p, n) ((void)(p), (void)(n))
#define VALGRIND_MAKE_MEM_DEFINED(p, n) ((void)(p), (void)(n))
#endif

void mark_secret(unsigned char *p, size_t n) { VALGRIND_MAKE_MEM_UNDEFINED(p, n); }
void mark_public(unsigned char *p, size_t n) { VALGRIND_MAKE_MEM_DEFINED(p, n); }
