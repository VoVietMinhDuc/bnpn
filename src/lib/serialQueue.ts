// Hàng đợi tuần tự: mỗi máy chỉ có tối đa 1 request nộp bài đang chờ.
// Người chơi bấm loạn cũng không tạo thêm tải; các lần bấm được xử lý lần lượt.

export function createSerialQueue() {
  let tail: Promise<unknown> = Promise.resolve();
  let pending = 0;

  return {
    /** Thêm việc vào cuối hàng; trả về kết quả của chính việc đó. */
    run<T>(task: () => Promise<T>): Promise<T> {
      pending++;
      const result = tail.then(task, task);
      tail = result.then(
        () => pending--,
        () => pending--,
      );
      return result;
    },
    get pending() {
      return pending;
    },
  };
}
